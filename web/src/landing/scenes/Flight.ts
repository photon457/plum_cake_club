// The pinned scroll story: hero, the sleigh flight, the dive into Appachan's window, and the sleeping house inside.
// One master timeline, 100 units long (1 unit = 1% of the pinned scroll), scrubbed by ScrollTrigger.
import { gsap, MotionPathPlugin, ScrollTrigger } from '../lib/gsap';
import { getLenis, startLenis } from '../lib/lenis';

/** Every timing in one place. Positions are percentages of the pinned scroll. Tune here. */
export const TIMING = {
  /** How long the pin lasts, as scroll distance past one screen: 600vh in all on desktop, 500vh on phones. */
  pinEnd: { desktop: '+=500%', mobile: '+=400%' },
  scrub: 1,
  hero: { start: 0, end: 12, copyFadeAt: 4, copyFadeFor: 6 },
  flight: { start: 12, end: 55, drift: 0.16 },
  /** Three big phrases, each about 8% long: in 2, hold 4, out 2. */
  beats: [14, 27, 40],
  beatLength: 8,
  starPulse: { at: 41.5, size: 1.15, seconds: 1.6 },
  descent: { start: 55, end: 80, zoom: 8.5, flightEnd: 76 },
  flood: { in: 66, inFor: 10, out: 84, outFor: 9 },
  inside: { start: 78, end: 100, captionAt: 90 },
  total: 100,
} as const;

/** The sleigh's route in a 1000 x 1000 box laid over the scene. It ends in the middle of the lit window (81.5%, 43%). */
const ROUTE = 'M130,700 C230,650 300,480 420,455 S540,570 660,545 S780,480 815,430';
const FLIGHT_SHARE = 0.8; // how much of the route is flown before the descent begins

const pick = <T extends Element>(selector: string, root: ParentNode = document) => root.querySelector<T>(selector)!;

export function initFlight() {
  startLenis();
  const stage = pick<HTMLElement>('#stage');
  const view = pick<HTMLElement>('#view');
  const world = pick<HTMLElement>('#world');
  const pan = pick<HTMLElement>('#pan');
  const sleigh = pick<HTMLElement>('#sleigh');
  const bob = pick<HTMLElement>('.sleigh__bob');
  const hero = pick<HTMLElement>('#hero-copy');
  const cue = pick<HTMLElement>('#cue');
  const flood = pick<HTMLElement>('#flood');
  const interior = pick<HTMLElement>('#interior');
  const caption = pick<HTMLElement>('.interior__caption');
  const star = pick<HTMLElement>('#paper-star');
  const route = pick<SVGPathElement>('#route');
  route.setAttribute('d', ROUTE);
  const beats = gsap.utils.toArray<HTMLElement>('.beat');
  const layers = gsap.utils.toArray<HTMLElement>('.layer[data-speed]');

  const mm = gsap.matchMedia();
  mm.add({ desktop: '(min-width: 768px)', mobile: '(max-width: 767px)' }, (context) => {
    const mobile = !!context.conditions?.mobile;
    const T = TIMING;
    const at = { desktop: { sleigh: 1 }, mobile: { sleigh: 1 } }; // room for per-size tweaks

    // Phones skip the far clouds and the near palms to stay light.
    const skipped = mobile ? ['#clouds', '#near'] : [];
    skipped.forEach((s) => gsap.set(s, { display: 'none' }));

    const alongRoute = (from: number, to: number) => ({ path: route, align: route, alignOrigin: [0.5, 0.5], autoRotate: true, start: from, end: to });
    gsap.set(sleigh, { motionPath: alongRoute(0, 0), scale: mobile ? 0.7 : 0.62, transformOrigin: '50% 50%' });
    gsap.set(world, { willChange: 'transform' });
    void at;

    // The little things that run on their own: the sleigh bobbing, the paper star swinging.
    gsap.to(bob, { y: -9, rotation: -1.4, duration: 1.7, yoyo: true, repeat: -1, ease: 'sine.inOut' });
    gsap.to(star, { rotation: 2.2, duration: 3.2, yoyo: true, repeat: -1, ease: 'sine.inOut', transformOrigin: '50% 5%' });

    const tl = gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: {
        id: 'flight', trigger: stage, start: 'top top', end: mobile ? T.pinEnd.mobile : T.pinEnd.desktop,
        pin: true, scrub: T.scrub, anticipatePin: 1, invalidateOnRefresh: true,
      },
    });
    tl.addLabel('hero', T.hero.start).addLabel('flight', T.flight.start).addLabel('descent', T.descent.start).addLabel('inside', T.inside.start);
    tl.set({}, {}, T.total); // makes the timeline exactly 100 units long

    // --- hero: copy and cue fade as the sleigh sets off
    tl.to(hero, { autoAlpha: 0, y: -30, duration: T.hero.copyFadeFor }, T.hero.copyFadeAt);
    tl.to(cue, { autoAlpha: 0, duration: 3 }, 1);

    // --- the flight: the sleigh follows the S-curve, the layers drift at their own speeds
    tl.to(sleigh, { scale: 1, duration: 6, ease: 'power1.out' }, 'flight');
    tl.to(sleigh, { motionPath: alongRoute(0, FLIGHT_SHARE), duration: T.flight.end - T.flight.start }, 'flight');
    layers.forEach((layer) => {
      const speed = Number(layer.dataset.speed);
      if (!speed) return;
      tl.to(layer, { x: () => -speed * world.offsetWidth * T.flight.drift, duration: T.flight.end - T.flight.start }, 'flight');
    });
    // The foreground palms sweep past early, then clear the house so nothing covers the window.
    if (!mobile) tl.to('#near', { opacity: 0, duration: 12 }, 'flight+=24');
    if (mobile) tl.to(pan, { x: () => Math.min(0, view.clientWidth - world.offsetWidth), ease: 'sine.inOut', duration: T.descent.start + 8 - T.flight.start }, 'flight');

    // --- three big phrases, placed in the top of the screen, clear of the sleigh
    T.beats.forEach((start, i) => {
      tl.addLabel(`beat${i + 1}`, start);
      tl.fromTo(beats[i], { autoAlpha: 0, y: 28 }, { autoAlpha: 1, y: 0, duration: 2, ease: 'power2.out' }, start);
      tl.to(beats[i], { autoAlpha: 0, y: -28, duration: 2, ease: 'power2.in' }, start + T.beatLength - 2);
    });
    tl.addLabel('starPulse', T.starPulse.at);
    tl.to(star, { scale: T.starPulse.size, duration: T.starPulse.seconds, ease: 'sine.inOut', yoyo: true, repeat: 1, transformOrigin: '50% 12%' }, 'starPulse');

    // --- the descent: the sleigh slows into the last stretch, then the whole scene pushes in on the window
    tl.addLabel('push', T.descent.start);
    tl.to(sleigh, { motionPath: alongRoute(FLIGHT_SHARE, 1), duration: T.descent.flightEnd - T.descent.start, ease: 'power2.out' }, 'descent');
    tl.to(sleigh, { scale: 0.28, duration: T.descent.flightEnd - T.descent.start, ease: 'power2.in' }, 'descent');
    tl.to(sleigh, { autoAlpha: 0, duration: 3 }, T.descent.flightEnd - 1);
    tl.to(world, { scale: T.descent.zoom, ease: 'power3.in', duration: T.descent.end - T.descent.start }, 'descent');
    tl.to('.layer--far', { opacity: 0.2, duration: 14 }, 'descent+=2');

    // --- the flood of amber, then the living room
    tl.addLabel('flood', T.flood.in);
    tl.to(flood, { opacity: 1, duration: T.flood.inFor, ease: 'power1.in' }, 'flood');
    tl.set(world, { autoAlpha: 0 }, T.descent.end);
    tl.fromTo(interior, { opacity: 0, scale: 1.08 }, { opacity: 1, scale: 1, duration: T.inside.end - T.inside.start, ease: 'power1.out' }, 'inside');
    tl.to(flood, { opacity: 0, duration: T.flood.outFor, ease: 'power1.out' }, T.flood.out);
    tl.fromTo(caption, { autoAlpha: 0, y: 18 }, { autoAlpha: 1, y: 0, duration: 6, ease: 'power2.out' }, T.inside.captionAt);

    return () => {
      gsap.set(skipped.join(',') || null, { clearProps: 'display' });
      gsap.set(world, { clearProps: 'willChange' });
    };
  });

  // Positions depend on fonts and images, so measure again when they are ready and when the screen turns.
  const refresh = () => ScrollTrigger.refresh();
  void document.fonts.ready.then(refresh);
  addEventListener('load', refresh);
  addEventListener('orientationchange', () => setTimeout(refresh, 250));

  // Buttons: both go to the shelf. "Skip the flight" jumps straight there and moves focus to the heading.
  const shelf = pick<HTMLElement>('#shelf');
  const shelfTitle = pick<HTMLElement>('#shelf-title');
  pick('#see-games').addEventListener('click', (e) => {
    e.preventDefault();
    const lenis = getLenis();
    if (lenis) lenis.scrollTo(shelf, { duration: 2.4 }); else shelf.scrollIntoView({ behavior: 'smooth' });
  });
  pick('#skip-flight').addEventListener('click', (e) => {
    e.preventDefault();
    const lenis = getLenis();
    if (lenis) lenis.scrollTo(shelf, { immediate: true }); else shelf.scrollIntoView();
    shelfTitle.focus({ preventScroll: true });
  });
  document.querySelectorAll<HTMLAnchorElement>('a[href^="#"]:not(#see-games):not(#skip-flight):not(.skip-link)').forEach((a) => {
    a.addEventListener('click', (e) => {
      const target = document.querySelector<HTMLElement>(a.getAttribute('href')!);
      const lenis = getLenis();
      if (!target || !lenis) return;
      e.preventDefault();
      lenis.scrollTo(target, { duration: 1.6 });
    });
  });

  return () => { mm.revert(); ScrollTrigger.getAll().forEach((t) => t.kill()); };
}

export { MotionPathPlugin };
