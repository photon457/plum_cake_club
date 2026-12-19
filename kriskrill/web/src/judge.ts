// Asks the backend about an answer. Set VITE_API_URL in web/.env.local to turn it on.
// Without it, or when a call fails or is slow, the built-in list decides.
import { type Question, type Verdict, match } from '../../shared/questions';

const API = import.meta.env.VITE_API_URL as string | undefined;

export async function judge(question: Question, answer: string): Promise<Verdict> {
  if (API) {
    try {
      const response = await fetch(`${API}/answer`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ question: question.id, answer }),
        signal: AbortSignal.timeout(6000),
      });
      if (!response.ok) throw new Error(`/answer returned ${response.status}`);
      const { valid, name, points, share } = await response.json();
      if (typeof valid === 'boolean' && typeof name === 'string' && typeof points === 'number' && points >= 0 && points <= 100) {
        return { valid, name, points, share: typeof share === 'number' ? share : undefined };
      }
    } catch (error) {
      console.warn('Judge unavailable, using the built-in list', error);
    }
  }
  const hit = match(question, answer);
  return hit ? { valid: true, ...hit } : { valid: false, name: answer, points: 0 };
}
