// Turns the microphone into a 0..1 noise level above the room's own silence.
import { CONFIG } from '../config';

export interface Mic {
  level(): number;
  /** Records a clip as base64 16 kHz 16-bit mono PCM, the format Transcribe takes. */
  record(seconds: number): Promise<string>;
}

const toDb = (rms: number) => 20 * Math.log10(Math.max(rms, 1e-6));

export async function startMic(): Promise<Mic> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: false },
  });
  const context = new AudioContext();
  await context.resume();
  const analyser = context.createAnalyser();
  analyser.fftSize = 1024;
  context.createMediaStreamSource(stream).connect(analyser);
  const samples = new Float32Array(analyser.fftSize);

  const readDb = () => {
    analyser.getFloatTimeDomainData(samples);
    let sum = 0;
    for (const s of samples) sum += s * s;
    return toDb(Math.sqrt(sum / samples.length));
  };

  const readings: number[] = [];
  const end = performance.now() + CONFIG.mic.calibrationSeconds * 1000;
  while (performance.now() < end) {
    await new Promise((resolve) => setTimeout(resolve, 50));
    readings.push(readDb());
  }
  readings.sort((a, b) => a - b);
  const silence = readings[Math.floor(readings.length / 2)]; // median ignores a stray cough

  let smooth = 0;
  const source = context.createMediaStreamSource(stream);
  function record(seconds: number) {
    return new Promise<string>((resolve) => {
      const node = context.createScriptProcessor(4096, 1, 1);
      const wanted = Math.round(seconds * 16000);
      const pcm = new Int16Array(wanted);
      const step = context.sampleRate / 16000;
      let written = 0;
      let position = 0;
      node.onaudioprocess = (event) => {
        const input = event.inputBuffer.getChannelData(0);
        for (; position < input.length && written < wanted; position += step) {
          pcm[written++] = Math.max(-1, Math.min(1, input[Math.floor(position)])) * 32767;
        }
        position -= input.length;
        if (written < wanted) return;
        node.onaudioprocess = null;
        node.disconnect();
        source.disconnect(node);
        const bytes = new Uint8Array(pcm.buffer);
        let binary = '';
        for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        resolve(btoa(binary));
      };
      source.connect(node);
      node.connect(context.destination); // some browsers only run the node when it is connected
    });
  }

  return {
    record,
    level() {
      const raw = Math.min(1, Math.max(0, (readDb() - silence - CONFIG.mic.marginDb) / CONFIG.mic.spanDb));
      smooth = raw > smooth ? raw : smooth * 0.9 + raw * 0.1; // rise fast, fall slowly
      return smooth;
    },
  };
}
