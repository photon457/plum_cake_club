/** Player-written text, cut short and unable to close the tags around it in a prompt. */
export const clean = (value: unknown, max: number) =>
  typeof value === 'string' ? value.replace(/[<>]/g, '').slice(0, max) : '';
