// Polly voice test: node scripts/polly-test.mjs  ->  scripts/polly-out/index.html (open it, click play)
// Calls the AWS CLI, so it uses your existing login. Cost: a few cents at most.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const AWS = process.env.AWS_BIN || 'aws';
const REGION = process.env.AWS_REGION || 'ap-southeast-2';
const out = join(dirname(fileURLToPath(import.meta.url)), 'polly-out');
mkdirSync(out, { recursive: true });

// Standard engine only: whispered, soft, vocal-tract-length, emphasis, breaths and pitch fail on neural/generative.
const voices = [['Aditi', 'standard'], ['Raveena', 'standard']];
const tract = (size, body) => `<amazon:effect vocal-tract-length="${size}">${body}</amazon:effect>`;
const hit = (word) => `<emphasis level="strong">${word}</emphasis>`;
const lines = {
  // Ammachi candidates: same words, different delivery
  'ammachi-1-natural': `<speak><prosody volume="loud" rate="95%">Ayyo! <break time="250ms"/> ${hit('Who')} ate the cake? <break time="300ms"/> Come here, right now!</prosody></speak>`,
  'ammachi-2-old-thin': `<speak>${tract('-8%', `<prosody volume="loud" pitch="-10%" rate="85%">Ayyo! <break time="250ms"/> ${hit('Who')} ate the cake? <break time="300ms"/> Come here, right now!</prosody>`)}</speak>`,
  'ammachi-3-old-deep': `<speak>${tract('+8%', `<prosody volume="loud" pitch="-15%" rate="82%">Ayyo! <break time="250ms"/> ${hit('Who')} ate the cake? <break time="300ms"/> Come here, right now!</prosody>`)}</speak>`,
  'ammachi-4-shaky': `<speak>${tract('+5%', '<prosody rate="82%" volume="loud"><prosody pitch="+12%">Ayyo!</prosody> <break time="250ms"/> <prosody pitch="-6%">Who</prosody> <prosody pitch="+8%">ate</prosody> <prosody pitch="-8%">the</prosody> <prosody pitch="+10%">cake?</prosody> <break time="300ms"/> <prosody pitch="-6%">Come</prosody> <prosody pitch="+6%">here,</prosody> <prosody pitch="-8%">right</prosody> <prosody pitch="+4%">now!</prosody></prosody>')}</speak>`,
  'ammachi-5-shrill': `<speak>${tract('-5%', `<prosody volume="x-loud" pitch="+18%" rate="112%">Ayyo! <break time="150ms"/> ${hit('Who')} ate the cake? <break time="200ms"/> Come here, right now!</prosody>`)}</speak>`,
  'ammachi-6-quiet-threat': `<speak>${tract('+5%', '<prosody pitch="-10%" rate="75%" volume="medium">Ayyo. <break time="600ms"/> Who ate the cake? <break time="700ms"/> Come here. <break time="300ms"/> Right now.</prosody>')}</speak>`,
  'cousin-whisper': '<speak><amazon:effect name="whispered"><prosody rate="90%">Shh! <break time="250ms"/> She is coming. <break time="200ms"/> Hide the cake, quickly!</prosody></amazon:effect></speak>',
  'kid-cousin': `<speak>${tract('-20%', `<prosody pitch="+25%" rate="115%">It was not me! <break time="150ms"/> I ${hit('swear')}! The dog ate it!</prosody>`)}</speak>`,
};

const run = promisify(execFile);
const jobs = Object.entries(lines).flatMap(([id, text]) => voices.map(([voice, engine]) => ({ id, text, voice, engine })));
const rows = [];
async function worker(start) { // 4 workers: each AWS CLI call is its own process, so keep the count low
  for (let i = start; i < jobs.length; i += 4) {
    const { id, text, voice, engine } = jobs[i];
    const file = `${id}-${voice}.mp3`;
    try {
      await run(AWS, ['polly', 'synthesize-speech', '--region', REGION, '--voice-id', voice, '--engine', engine,
        '--language-code', 'en-IN', '--text-type', 'ssml', '--output-format', 'mp3', '--text', text, join(out, file)]);
      rows[i] = `<tr><td>${id}</td><td>${voice}</td><td><audio controls src="${file}"></audio></td></tr>`;
      console.log('ok  ', file);
    } catch (e) {
      process.exitCode = 1;
      console.log('FAIL', file, String(e.stderr || e.message).trim());
    }
  }
}
await Promise.all([0, 1, 2, 3].map(worker));
writeFileSync(join(out, 'index.html'), `<!doctype html><meta charset="utf-8"><title>Polly test</title>
<style>body{font:15px sans-serif;margin:2rem}td{padding:.3rem .8rem;border-bottom:1px solid #ddd}</style>
<table>${rows.join('\n')}</table>`);
console.log(`\nOpen ${join(out, 'index.html')}`);
