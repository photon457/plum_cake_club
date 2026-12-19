const query = () => window.matchMedia('(prefers-reduced-motion: reduce)');

/** True when the visitor asked their system for less motion. `?motion=off` does the same, for testing the plain page. */
export const prefersReducedMotion = () => query().matches || /[?&]motion=off/.test(location.search);

/** Calls back when that setting changes. Returns a function that stops listening. */
export function useReducedMotion(onChange: (reduced: boolean) => void): () => void {
  const list = query();
  const handler = () => onChange(list.matches);
  list.addEventListener('change', handler);
  return () => list.removeEventListener('change', handler);
}
