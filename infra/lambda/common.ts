import { BedrockRuntimeClient, ConverseCommand } from '@aws-sdk/client-bedrock-runtime';
import { PollyClient, SynthesizeSpeechCommand, type VoiceId } from '@aws-sdk/client-polly';

export const MODEL = 'global.anthropic.claude-haiku-5-5';

const bedrock = new BedrockRuntimeClient({});
const polly = new PollyClient({});

export async function askClaude(system: string, user: string, maxTokens: number): Promise<string> {
  const { output } = await bedrock.send(new ConverseCommand({
    modelId: MODEL,
    system: [{ text: system }],
    messages: [{ role: 'user', content: [{ text: user }] }],
    inferenceConfig: { maxTokens },
    additionalModelRequestFields: { thinking: { type: 'disabled' } }, // thinking costs seconds
  }));
  return output?.message?.content?.map((block) => block.text ?? '').join('').trim() ?? '';
}

/** MP3 of `text`, or undefined: the game can speak the line itself, so this never fails a request. */
export async function speech(text: string, voice: VoiceId): Promise<Uint8Array | undefined> {
  try {
    const { AudioStream } = await polly.send(new SynthesizeSpeechCommand({
      Text: text, VoiceId: voice, Engine: 'neural', OutputFormat: 'mp3',
    }));
    return await AudioStream?.transformToByteArray();
  } catch (error) {
    console.warn('Polly failed', error);
    return undefined;
  }
}

export interface Event { body?: string; isBase64Encoded?: boolean }

export const json = (statusCode: number, body: unknown) => ({
  statusCode, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
});

export function readBody(event: Event): Record<string, unknown> | null {
  try {
    const text = event.isBase64Encoded ? Buffer.from(event.body ?? '', 'base64').toString() : event.body ?? '';
    const body = JSON.parse(text);
    return body && typeof body === 'object' ? body : null;
  } catch {
    return null;
  }
}

/** Player-written text, cut short and unable to close the tags around it in a prompt. */
export const clean = (value: unknown, max: number) =>
  typeof value === 'string' ? value.replace(/[<>]/g, '').slice(0, max) : '';
