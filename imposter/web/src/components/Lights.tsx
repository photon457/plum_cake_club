const COLOURS = ['#ff5a5f', '#eeb94f', '#5fd39b', '#fffaf0'];

/** A string of fairy lights across the top of the screen: four loops of wire, four bulbs on each. */
export const Lights = () => (
  <svg aria-hidden="true" viewBox="0 0 400 34" className="pointer-events-none absolute inset-x-0 top-[env(safe-area-inset-top)] w-full">
    <path d="M0 2q50 30 100 0q50 30 100 0q50 30 100 0q50 30 100 0" fill="none" stroke="#06190f" strokeWidth="2" />
    {Array.from({ length: 16 }, (_, i) => {
      const t = ((i % 4) + 0.5) / 4, x = (Math.floor(i / 4) + t) * 100, y = 2 + 60 * t * (1 - t);
      return <ellipse key={i} className="bulb" style={{ animationDelay: `${-((i * 0.7) % 2.4)}s` }} cx={x} cy={y + 6} rx="4" ry="6" fill={COLOURS[i % 4]} />;
    })}
  </svg>
);
