import { beforeEach, expect, test, vi } from 'vitest';
import { QUESTIONS } from '../../shared/questions';

vi.stubEnv('VITE_API_URL', 'https://api.test');
const { judge } = await import('./judge');
const reindeer = QUESTIONS.find((q) => q.id === 'reindeer')!;
const respond = vi.fn<typeof fetch>();
vi.stubGlobal('fetch', respond);
beforeEach(() => { respond.mockReset(); vi.spyOn(console, 'warn').mockImplementation(() => {}); });

test('the backend decides when it answers', async () => {
  respond.mockResolvedValue(Response.json({ valid: true, name: 'Rudolph', points: 45, share: 0.05 }));
  expect(await judge(reindeer, 'rudolf')).toEqual({ valid: true, name: 'Rudolph', points: 45, share: 0.05 });
  expect(respond).toHaveBeenCalledWith('https://api.test/answer', expect.objectContaining({ body: '{"question":"reindeer","answer":"rudolf"}' }));
});

test('the built-in list decides when the backend is down, failing or talking nonsense', async () => {
  respond.mockRejectedValueOnce(new Error('offline'));
  respond.mockResolvedValueOnce(new Response('', { status: 502 }));
  respond.mockResolvedValueOnce(Response.json({ valid: true, name: 'Rudolph', points: 9000 }));
  for (let i = 0; i < 3; i++) expect(await judge(reindeer, 'rudolf')).toEqual({ valid: true, name: 'Rudolph', points: 10 });
  expect(await judge(reindeer, 'toaster')).toMatchObject({ valid: false, points: 0 });
});
