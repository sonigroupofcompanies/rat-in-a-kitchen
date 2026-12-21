import React from 'react';
import { WIDTH, HEIGHT } from '../game/constants';
import { Icon, Rich } from '../ui/Icon';
import { ICONS } from '../ui/icons';

/**
 * Cut-away of the tunnel network, shown while a rat is underground.
 * The nest is the hub; every hole the rats have dug (or gnawed) is linked to it by a curved tunnel.
 * The exit the rat will pop out of pulses, and plugged holes are crossed out.
 */
export default function TunnelMap({ t }) {
  const nest = t.holes[0];
  const open = t.holes.filter((h) => h.open);
  const order = new Map(open.map((h, i) => [h.id, i]));
  const curve = (h) => {
    const mx = (nest.x + h.x) / 2, my = (nest.y + h.y) / 2;
    const dx = h.x - nest.x, dy = h.y - nest.y, len = Math.hypot(dx, dy) || 1;
    const bend = Math.min(120, len * 0.22);
    return `M ${nest.x} ${nest.y} Q ${mx + (-dy / len) * bend} ${my + (dx / len) * bend} ${h.x} ${h.y}`;
  };
  return (
    <div className="tunnelmap glass" aria-label="Tunnel map">
      <div className="tm-title">
        <span><Icon n="hole" /> Underground</span>
        <small>{t.travelling ? 'scurrying through the tunnels…' : '←/→ pick an exit · E pop out'}</small>
      </div>
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="tm-svg">
        <defs>
          <linearGradient id="tm-soil" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#4a3320" />
            <stop offset="1" stopColor="#2a1c11" />
          </linearGradient>
          <pattern id="tm-pebbles" width="90" height="90" patternUnits="userSpaceOnUse">
            <circle cx="14" cy="20" r="4" fill="#5d4129" />
            <circle cx="60" cy="48" r="6" fill="#3a2716" />
            <circle cx="34" cy="74" r="3" fill="#6b4c30" />
            <circle cx="78" cy="12" r="3" fill="#6b4c30" />
          </pattern>
        </defs>
        <rect width={WIDTH} height={HEIGHT} fill="url(#tm-soil)" />
        <rect width={WIDTH} height={HEIGHT} fill="url(#tm-pebbles)" opacity="0.7" />
        {open.filter((h) => h !== nest).map((h) => {
          const on = t.sel === h.id;
          return (
            <g key={h.id}>
              <path d={curve(h)} stroke="#1b110a" strokeWidth="44" strokeLinecap="round" fill="none" />
              <path d={curve(h)} stroke={on ? '#8a6238' : '#5e4025'} strokeWidth="30" strokeLinecap="round" fill="none" />
              <path d={curve(h)} stroke="#e6c690" strokeWidth="5" strokeLinecap="round" strokeDasharray="4 22" fill="none" opacity={on ? 0.95 : 0.5} className={on ? 'tm-flow' : ''} />
            </g>
          );
        })}
        {t.holes.map((h) => {
          const isNest = h === nest;
          const on = t.sel === h.id;
          const n = order.get(h.id);
          return (
            <g key={h.id} transform={`translate(${h.x} ${h.y})`}>
              {on && <circle r="58" fill="none" stroke="#ffd34d" strokeWidth="8" className="tm-pulse" />}
              <circle r={isNest ? 46 : 32} fill={h.open ? '#120b06' : '#2d241c'} stroke={h.open ? '#c9a26b' : '#66594a'} strokeWidth="8" />
              {h.open ? (
                isNest ? <g transform="translate(-22 -22) scale(1.4)" dangerouslySetInnerHTML={{ __html: ICONS.rat }} /> : <text y="11" textAnchor="middle" fontSize="30" fontWeight="800" fill="#ffe9bd">{n}</text>
              ) : (
                <g transform="translate(-10 -10) scale(.62)" style={{ color: '#9b8c79' }} dangerouslySetInnerHTML={{ __html: ICONS.x }} />
              )}
              {isNest && <text y="-62" textAnchor="middle" fontSize="30" fontWeight="800" fill="#ffd34d">NEST</text>}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
