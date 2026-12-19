// Writes the question bank, shared/bank.json, ahead of time with an AI on OpenRouter. No question is made during a game.
//   npm --prefix infra run questions             adds five questions for every theme
//   npm --prefix infra run questions -- music    only themes with "music" in the name
// Needs OPENROUTER_API_KEY, in web/.env.local or the environment. Read the new questions before you commit them.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { QUESTIONS, type Question, TIERS, faults, normalise } from '../../../shared/chrillion/questions';

const ENV = fileURLToPath(new URL('../../../web/.env.local', import.meta.url));
if (existsSync(ENV)) process.loadEnvFile(ENV);
const KEY = process.env.OPENROUTER_API_KEY;
if (!KEY) throw new Error('Put OPENROUTER_API_KEY in web/.env.local first.');
const MODEL = process.env.OPENROUTER_WRITER || 'anthropic/claude-opus-5.5';
const EACH = 5;
const BANK = fileURLToPath(new URL('../../../shared/chrillion/bank.json', import.meta.url));
const THEMES = [
  'food and drink at Christmas and in winter',
  'films, television and books about Christmas or winter',
  'music and sounds of Christmas',
  'decorations and things around the house at Christmas',
  'snow, ice, weather and nature in winter',
  'animals and birds of cold places',
  'winter sports, travel and cold places of the world',
  'gifts, toys and wrapping',
  'Christmas in India and around the world: customs, places, sweets',
  'famous characters and people of Christmas stories, real or made up',
];

const SYSTEM = `You write questions for a family Christmas quiz played in India by children and grandparents together.
Each question is open: many answers are right, and a rarer right answer scores more.

A good question:
- starts with "Name" and is under 60 characters, in plain words a ten-year-old knows
- asks for one kind of thing, with a clear test of what is right, so nobody can argue about it
- has at least 25 right answers, some that everyone thinks of and some that few do
- does not depend on opinion, on this year's news, or on one country's shops or television
- belongs to Christmas, winter or the New Year, and not just to any day of the year
- is not a smaller, larger or reworded version of another question

The answers:
- Every one must be plainly true. If you are not sure, leave it out. Never invent one to fill a list.
- List every right answer that players are at all likely to type: a right answer missing from the list is marked wrong. Aim for 35 to 60.
- Each answer is the shortest usual name, 1 to 4 words.
- Give other spellings and names for the same thing after "|", like "Sweater|jumper|pullover". Put Indian names and spellings in too. Plurals, capitals, accents and a leading "the" are handled already, so leave them out.
- Never put the same thing in twice, or a general word beside its own special case unless both truly answer the question.
- Nothing rude, frightening, or insulting to any faith.

Sort the answers by how many players in a hundred would give them:
"10": 20 or more, the first things everyone says (2 to 4 answers)
"25": 9 to 20 (3 to 6 answers)
"45": 4 to 9
"70": 1 to 4
"100": fewer than 1, yet still clearly right

Reply with a JSON array only, each item being:
{"id": "one short lowercase word", "prompt": "Name ...", "answers": {"10": [], "25": [], "45": [], "70": [], "100": []}}`;

async function write(theme: string): Promise<Question[]> {
  const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}` },
    body: JSON.stringify({
      model: MODEL, max_tokens: 24000,
      messages: [
        { role: 'system', content: SYSTEM },
        { role: 'user', content: `Write ${EACH} questions on this theme: ${theme}.\n\nAlready used, so do not repeat or come close to these:\n${QUESTIONS.map((q) => `- ${q.prompt}`).join('\n')}` },
      ],
    }),
  });
  if (!response.ok) throw new Error(`OpenRouter answered ${response.status}: ${(await response.text()).slice(0, 300)}`);
  const { choices: [{ message, finish_reason: reason }] } = await response.json() as { choices: { message: { content: string }; finish_reason: string }[] };
  const text = message.content;
  if (reason !== 'stop') throw new Error(`stopped early: ${reason}`);
  return JSON.parse(text.slice(text.indexOf('['), text.lastIndexOf(']') + 1));
}

/** Keeps the first of any spelling listed twice. */
function tidy(question: Question): Question {
  const seen = new Set<string>();
  const answers = Object.fromEntries(TIERS.map((points) => [points, (question.answers?.[points] ?? []).flatMap((entry) => {
    const spellings = entry.split('|').map((s) => s.trim()).filter((s) => normalise(s));
    if (!spellings.length || seen.has(normalise(spellings[0]))) return [];
    const fresh = spellings.filter((s) => { const key = normalise(s); return !seen.has(key) && seen.add(key); });
    return [fresh.join('|')];
  })]));
  return { id: question.id, prompt: question.prompt, answers: answers as Question['answers'] };
}

const bank: Question[] = JSON.parse(readFileSync(BANK, 'utf8'));
const taken = new Set(QUESTIONS.flatMap((q) => [q.id, normalise(q.prompt)]));
const themes = THEMES.filter((theme) => theme.toLowerCase().includes((process.argv[2] ?? '').toLowerCase()));
await Promise.all(themes.map(async (theme) => {
  try {
    for (const question of (await write(theme)).map(tidy)) {
      const wrong = faults(question);
      while (taken.has(question.id)) question.id += 'x';
      if (taken.has(normalise(question.prompt))) wrong.push('asked already');
      if (wrong.length) { console.warn('LEFT OUT', question.prompt, wrong); continue; }
      taken.add(question.id).add(normalise(question.prompt));
      bank.push(question);
    }
  } catch (error) {
    process.exitCode = 1;
    console.error('FAILED', theme, error);
  }
}));
// One question a line keeps changes easy to read.
writeFileSync(BANK, `[\n${bank.map((q) => JSON.stringify(q)).join(',\n')}\n]\n`);
console.log(`${bank.length} questions in the bank`);
