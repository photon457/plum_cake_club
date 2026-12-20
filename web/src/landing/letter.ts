// The hidden letter: it is tucked into the plum cake Appachan is holding. A link ending in #cake opens it straight away.
const letter = document.getElementById('letter') as HTMLDialogElement;
const send = document.getElementById('letter-send') as HTMLButtonElement;
const sendText = send.textContent!;
const HERE = '#cake';

function open() {
  if (letter.open) return;
  letter.showModal();
  letter.scrollTop = 0;
}

document.getElementById('cake')!.addEventListener('click', open);
document.getElementById('letter-close')!.addEventListener('click', () => letter.close());
// A tap on the dark around the letter puts it away too.
letter.addEventListener('click', (e) => { if (e.target === letter) letter.close(); });
letter.addEventListener('close', () => {
  send.textContent = sendText;
  if (location.hash === HERE) history.replaceState(null, '', location.pathname + location.search);
});

send.addEventListener('click', async () => {
  const text = 'This made me think of you. Shall we play something together?', url = `${location.origin}/${HERE}`;
  if (matchMedia('(pointer: coarse)').matches && navigator.share) {
    try { await navigator.share({ text, url }); } catch { /* they closed it */ }
    return;
  }
  try {
    await navigator.clipboard.writeText(`${text} ${url}`);
    send.textContent = 'Copied. Paste it in a message';
  } catch { window.prompt('Copy this:', `${text} ${url}`); }
});

const arrived = () => { if (location.hash === HERE) open(); };
addEventListener('hashchange', arrived);
arrived();
