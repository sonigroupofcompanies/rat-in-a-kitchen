import { ICONS, EMOJI } from './icons.js';

// <Icon n="cheese" /> — inline SVG sized to the surrounding text (1.15em).
export function Icon({ n, size, className = '', title }) {
  const body = ICONS[n];
  if (!body) return null;
  const st = size ? { width: size, height: size } : undefined;
  return (
    <svg className={`ico ${className}`} style={st} viewBox="0 0 32 32" aria-hidden={title ? undefined : true} role={title ? 'img' : undefined} dangerouslySetInnerHTML={{ __html: (title ? `<title>${title}</title>` : '') + body }} />
  );
}

const RE = new RegExp(`(${Object.keys(EMOJI).sort((a, b) => b.length - a.length).join('|')})\uFE0F?`, 'gu');

// Render a string that may still contain emoji, swapping each for its SVG icon.
export function Rich({ children }) {
  const s = typeof children === 'string' ? children : String(children ?? '');
  const out = []; let last = 0, m, k = 0;
  RE.lastIndex = 0;
  while ((m = RE.exec(s))) {
    if (m.index > last) out.push(s.slice(last, m.index));
    out.push(<Icon key={k++} n={EMOJI[m[1]]} />);
    last = m.index + m[0].length;
  }
  if (last < s.length) out.push(s.slice(last));
  return <>{out}</>;
}
