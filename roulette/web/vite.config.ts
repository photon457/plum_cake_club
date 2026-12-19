import { defineConfig } from 'vite';
import { rouletteDev } from './tools/roulette-dev';

export default defineConfig({ plugins: [rouletteDev()], build: { target: 'esnext' } });
