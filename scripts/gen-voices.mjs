// Makes web/public/voices/*.mp3 from web/src/audio/voiceLines.json with Amazon Polly. Run it after changing a line:
//   node scripts/gen-voices.mjs
// Uses the AWS CLI's login (AWS_BIN, AWS_PROFILE and AWS_REGION are respected). A full run costs a few cents.
import { execFile } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const path = (p) => fileURLToPath(new URL(p, import.meta.url));
const LINES = JSON.parse(readFileSync(path('../web/src/audio/voiceLines.json'), 'utf8'));
const out = path('../web/public/voices/');

// Only the standard engine takes pitch, vocal tract, soft and whispered. Generative takes rate and volume.
const prosody = (attrs) => (text) => `<prosody ${attrs}>${text}</prosody>`;
const tract = (size, inner) => (text) => `<amazon:effect vocal-tract-length="${size}">${inner(text)}</amazon:effect>`;
const STYLES = {
  ammachiShout: ['Raveena', 'standard', tract('-5%', prosody('volume="x-loud" pitch="+18%" rate="112%"'))],
  ammachiCold: ['Raveena', 'standard', tract('+5%', prosody('pitch="-10%" rate="80%"'))],
  ammachiSoft: ['Raveena', 'standard', (text) => `<amazon:effect phonation="soft">${tract('+5%', prosody('volume="loud" pitch="+4%" rate="85%"'))(text)}</amazon:effect>`],
  kid: ['Aditi', 'standard', tract('-20%', prosody('pitch="+25%" rate="115%"'))],
  whisper: ['Aditi', 'standard', (text) => `<amazon:effect name="whispered">${prosody('rate="90%"')(text)}</amazon:effect>`],
  appachan: ['Arjun', 'generative', prosody('rate="80%"')],
  uncle: ['Arjun', 'generative', prosody('rate="105%"')],
  aunty: ['Kajal', 'generative', prosody('volume="loud" rate="105%"')],
};
const escape = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;');

mkdirSync(out, { recursive: true });
const jobs = Object.entries(LINES).flatMap(([key, { style, lines }]) => lines.map((text, i) => ({ file: `${key}-${i}.mp3`, style, text })));
const queue = [...jobs];
async function worker() {
  for (let job = queue.shift(); job; job = queue.shift()) {
    const [voice, engine, wrap] = STYLES[job.style];
    try {
      await run(process.env.AWS_BIN || 'aws', ['polly', 'synthesize-speech', '--region', process.env.AWS_REGION || 'ap-southeast-2',
        '--voice-id', voice, '--engine', engine, '--output-format', 'mp3', '--text-type', 'ssml',
        '--text', `<speak>${wrap(escape(job.text))}</speak>`, out + job.file]);
    } catch (error) {
      process.exitCode = 1;
      console.error('FAILED', job.file, String(error.stderr || error.message).trim());
    }
  }
}
await Promise.all([worker(), worker(), worker(), worker()]); // each call is its own process, so only a few at once

const wanted = new Set(jobs.map((job) => job.file));
for (const file of readdirSync(out)) if (file.endsWith('.mp3') && !wanted.has(file)) rmSync(out + file);
console.log(`${jobs.length} lines in ${out}`);
