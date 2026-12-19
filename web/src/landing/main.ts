import '@fontsource/baloo-chettan-2/latin-500.css';
import '@fontsource/baloo-chettan-2/latin-700.css';
import '@fontsource/baloo-chettan-2/malayalam-500.css';
import './styles/landing.css';
import { starField } from './components/StarField';
import { SITE, SITE_NAME } from './config/site';
import { prefersReducedMotion, useReducedMotion } from './hooks/useReducedMotion';
import { initJoinStrip } from './scenes/JoinStrip';
import { initShelf } from './scenes/Shelf';

document.querySelectorAll('[data-site-name]').forEach((n) => { n.textContent = SITE_NAME; });
document.getElementById('stars')!.innerHTML = starField();
(document.getElementById('link-github') as HTMLAnchorElement).href = SITE.github;
if (SITE.demoVideo) {
  const demo = document.getElementById('link-demo') as HTMLAnchorElement;
  demo.href = SITE.demoVideo;
  demo.hidden = false;
}

initShelf();
initJoinStrip();

// The scroll story loads on its own, so the shelf and the links work even if it fails.
if (!prefersReducedMotion()) {
  import('./scenes/Flight').then((m) => m.initFlight()).catch((error) => {
    console.warn('The scroll story could not start; showing the plain page.', error);
    document.documentElement.classList.remove('js-motion');
  });
}
useReducedMotion(() => location.reload()); // switching the system setting while the page is open starts over cleanly
