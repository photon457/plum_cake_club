// Puts the landing page and every game on one site.
//   node site.mjs           builds it into dist/
//   node site.mjs deploy    builds it and puts it online (needs an AWS login)
// A new game: give it <name>/web with a .env.production, add its name to GAMES, and link to /<name>/ from landing/web/index.html.
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const GAMES = ['appachan', 'roulette', 'kriskrill', 'imposter'];
const APP = 'family-games', BRANCH = 'main', REGION = 'ap-southeast-2';
process.chdir(import.meta.dirname);

const build = (name, base) => new Promise((done, fail) => {
  const child = spawn(`npm --prefix ${name}/web run build -- --base=${base}`, { shell: true });
  let said = '';
  for (const out of [child.stdout, child.stderr]) out.on('data', (d) => { said += d; });
  child.on('close', (code) => (code ? fail(new Error(`${name} did not build:\n${said}`)) : done()));
});
await Promise.all([build('landing', '/'), ...GAMES.map((g) => build(g, `/${g}/`))]);
rmSync('dist', { recursive: true, force: true });
cpSync('landing/web/dist', 'dist', { recursive: true });
for (const g of GAMES) cpSync(`${g}/web/dist`, `dist/${g}`, { recursive: true });
const files = readdirSync('dist', { recursive: true }).map((f) => f.replaceAll('\\', '/')).filter((f) => statSync(`dist/${f}`).isFile());
console.log(`Built ${files.length} files into dist/`);

if (process.argv[2] === 'deploy') {
  const aws = (...args) => JSON.parse(execFileSync('aws', ['amplify', ...args, '--region', REGION, '--output', 'json'], { encoding: 'utf8', maxBuffer: 1e8 }) || '{}');
  let app = aws('list-apps', '--max-results', '100').apps.find((a) => a.name === APP);
  if (!app) {
    app = aws('create-app', '--name', APP, '--platform', 'WEB').app;
    aws('create-branch', '--app-id', app.appId, '--branch-name', BRANCH, '--stage', 'PRODUCTION');
  }
  const map = join(mkdtempSync(join(tmpdir(), 'site-')), 'files.json');
  writeFileSync(map, JSON.stringify(Object.fromEntries(files.map((f) => [f, createHash('md5').update(readFileSync(`dist/${f}`)).digest('hex')]))));
  const { jobId, fileUploadUrls } = aws('create-deployment', '--app-id', app.appId, '--branch-name', BRANCH, '--file-map', `file://${map}`);
  const waiting = Object.entries(fileUploadUrls);
  await Promise.all(Array.from({ length: 8 }, async () => {
    for (let next; (next = waiting.pop());) {
      const sent = await fetch(next[1], { method: 'PUT', body: readFileSync(`dist/${next[0]}`) });
      if (!sent.ok) throw new Error(`Could not upload ${next[0]}: ${sent.status}`);
    }
  }));
  aws('start-deployment', '--app-id', app.appId, '--branch-name', BRANCH, '--job-id', jobId);
  for (let status = 'PENDING'; status !== 'SUCCEED';) {
    await new Promise((r) => setTimeout(r, 3000));
    ({ status } = aws('get-job', '--app-id', app.appId, '--branch-name', BRANCH, '--job-id', jobId).job.summary);
    if (status === 'FAILED' || status === 'CANCELLED') throw new Error(`Amplify says ${status}`);
  }
  console.log(`Online: https://${BRANCH}.${app.defaultDomain}/`);
}
