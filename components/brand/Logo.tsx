/**
 * Ceempod lockup (pod mark + wordmark), geometry copied from the legacy page.
 * `tone="light"` is for light backgrounds (header); `tone="dark"` is for dark backgrounds (footer).
 */
const TONES = {
  light: { dots: '#4338E8', text: '#0B1020', accent: '#4338E8' },
  dark: { dots: '#fff', text: '#fff', accent: '#B9B5FF' },
} as const;

const DOTS: ReadonlyArray<[string, string]> = [
  ['47.56', '16.44'], ['32.00', '10.00'], ['16.44', '16.44'], ['10.00', '32.00'],
  ['16.44', '47.56'], ['32.00', '54.00'], ['47.56', '47.56'],
];

export function Logo({ tone }: { tone: keyof typeof TONES }) {
  const c = TONES[tone];
  return (
    <svg viewBox="0 0 280 64" role="img" aria-label="Ceempod">
      {DOTS.map(([cx, cy]) => (
        <circle key={cx + cy} cx={cx} cy={cy} r="5.2" fill={c.dots} />
      ))}
      <circle cx="32" cy="32" r="7.6" fill="#FFB020" />
      <text x="76" y="44" fontFamily="Inter, Arial, sans-serif" fontWeight="700" fontSize="40" letterSpacing="-1.2" fill={c.text}>
        ceem<tspan fill={c.accent}>pod</tspan>
      </text>
    </svg>
  );
}
