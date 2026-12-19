import { SITE } from '../config/site';

const ROOM_CODE = /^[A-HJ-NP-Z]{4}$/; // the game's own rule: four letters, never I or O

export function initJoinStrip() {
  const form = document.getElementById('join-form') as HTMLFormElement;
  const input = document.getElementById('room-code') as HTMLInputElement;
  const error = document.getElementById('join-error')!;

  const fail = (message: string) => {
    error.textContent = message;
    input.setAttribute('aria-invalid', 'true');
    input.focus();
  };
  input.addEventListener('input', () => {
    input.value = input.value.toUpperCase();
    error.textContent = '';
    input.removeAttribute('aria-invalid');
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const code = input.value.trim().toUpperCase();
    if (!code) return fail('Type the four-letter code you were sent.');
    if (code.length !== 4) return fail('A room code has four letters.');
    if (!ROOM_CODE.test(code)) return fail('Room codes use letters only, and never I or O.');
    const url = new URL(SITE.appachanUrl, location.href);
    url.searchParams.set('join', code);
    location.assign(url);
  });
}
