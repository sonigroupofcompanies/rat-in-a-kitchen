import React from 'react';

/** The title-screen rat: drawn in SVG (not an emoji), sitting up and nibbling a cheese wedge.
 *  Grey fur, pink ears / feet / tail like the rat in the game. The nose twitches, the eye blinks, the tail sways. */
export default function RatLogo({ size = 230 }) {
  return (
    <svg className="rat-logo" width={size} height={size * 0.73} viewBox="0 0 280 205" role="img" aria-label="A grey rat nibbling a piece of cheese">
      <defs>
        <linearGradient id="rl-fur" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#aaa49d" /><stop offset="0.55" stopColor="#8a847d" /><stop offset="1" stopColor="#6c675f" />
        </linearGradient>
        <linearGradient id="rl-head" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#b3ada5" /><stop offset="1" stopColor="#8d8780" />
        </linearGradient>
        <radialGradient id="rl-belly" cx="0.5" cy="0.4" r="0.7">
          <stop offset="0" stopColor="#efe8dc" /><stop offset="1" stopColor="#cfc6b8" />
        </radialGradient>
        <linearGradient id="rl-cheese" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffe27a" /><stop offset="1" stopColor="#f2a81d" />
        </linearGradient>
        <radialGradient id="rl-glow" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#ffd98a" stopOpacity="0.28" /><stop offset="1" stopColor="#ffd98a" stopOpacity="0" />
        </radialGradient>
      </defs>

      <ellipse cx="140" cy="100" rx="130" ry="92" fill="url(#rl-glow)" />
      <ellipse cx="136" cy="192" rx="96" ry="9" fill="#000" opacity="0.38" />

      {/* tail: curls out behind and sways */}
      <g className="rl-tail">
        <path d="M70 168 C 22 170, 6 132, 30 110 C 48 94, 40 70, 20 66" fill="none" stroke="#e4a29d" strokeWidth="8" strokeLinecap="round" />
        <path d="M70 168 C 22 170, 6 132, 30 110 C 48 94, 40 70, 20 66" fill="none" stroke="#b9736f" strokeWidth="8" strokeLinecap="round" strokeDasharray="1.2 5.5" opacity="0.7" />
        <path d="M70 168 C 22 170, 6 132, 30 110 C 48 94, 40 70, 20 66" fill="none" stroke="#f6c9c3" strokeWidth="2" strokeLinecap="round" opacity="0.6" transform="translate(0 -2)" />
      </g>

      <g className="rl-body">
        {/* far ear, behind the head */}
        <ellipse cx="160" cy="62" rx="15" ry="17" fill="#76716a" />
        {/* body */}
        <path d="M66 168 C 54 124, 80 84, 126 80 C 156 78, 176 96, 180 122 C 184 150, 170 172, 144 176 L 90 178 C 74 178, 68 174, 66 168 Z" fill="url(#rl-fur)" />
        {/* belly and chest */}
        <path d="M130 102 C 160 96, 182 118, 176 146 C 172 164, 154 174, 138 172 C 124 150, 120 122, 130 102 Z" fill="url(#rl-belly)" />
        {/* haunch and hind foot */}
        <ellipse cx="102" cy="150" rx="34" ry="29" fill="#7c776f" />
        <path d="M100 150 C 112 138, 132 146, 130 160" fill="none" stroke="#6a655e" strokeWidth="1.5" opacity="0.6" />
        <path d="M70 182 C 84 170, 114 172, 124 180 C 128 186, 120 190, 112 190 L 78 190 C 70 190, 66 186, 70 182 Z" fill="#e8b0ab" />
        <path d="M100 189 l0 -4 M108 189 l0 -4 M116 189 l0 -4" stroke="#b9736f" strokeWidth="1.5" strokeLinecap="round" />
        {/* fur texture */}
        <g stroke="#5f5a53" strokeWidth="1.3" strokeLinecap="round" opacity="0.5">
          <path d="M84 118 l6 6 M96 104 l5 7 M112 96 l4 7 M78 140 l7 3 M138 92 l3 7" />
        </g>
      </g>

      {/* head: facing right, long pointed muzzle */}
      <g className="rl-head">
        <path d="M138 96 C 142 66, 176 52, 204 62 C 220 68, 232 80, 250 92 C 256 96, 254 102, 248 104 C 232 108, 212 118, 192 118 C 164 118, 136 112, 138 96 Z" fill="url(#rl-head)" />
        {/* cheek and muzzle shading */}
        <path d="M196 104 C 214 100, 232 96, 248 98" fill="none" stroke="#d9d1c5" strokeWidth="4" strokeLinecap="round" opacity="0.55" />
        {/* near ear */}
        <ellipse cx="176" cy="66" rx="18" ry="20" fill="#8a847d" />
        <ellipse cx="177" cy="68" rx="12" ry="14" fill="#eaa9ad" />
        <ellipse cx="177" cy="68" rx="7" ry="9" fill="#f6c6c8" opacity="0.8" />
        {/* eye */}
        <g className="rl-eye">
          <circle cx="214" cy="80" r="5.2" fill="#17110d" />
          <circle cx="215.8" cy="78.2" r="1.7" fill="#fff" />
        </g>
        <path d="M206 72 q8 -5 16 -1" fill="none" stroke="#5f5a53" strokeWidth="2" strokeLinecap="round" opacity="0.7" />
        {/* nose, teeth, whiskers: the twitchy bit */}
        <g className="rl-snout">
          <ellipse cx="252" cy="93" rx="6.5" ry="5.2" fill="#e98a94" />
          <ellipse cx="250.5" cy="91.4" rx="2.4" ry="1.5" fill="#fff" opacity="0.7" />
          <path d="M240 104 l-1 7 q3 2 6 0 l0 -6 z M246 104 l0 6 q3 2 5 -1 l-1 -5 z" fill="#fffaf0" stroke="#d8cdb8" strokeWidth="0.8" />
          <g stroke="#f1ece2" strokeWidth="1.3" strokeLinecap="round" fill="none" opacity="0.95">
            <path d="M238 97 C 252 92, 266 86, 278 80" />
            <path d="M238 100 C 254 99, 268 98, 279 99" />
            <path d="M238 103 C 252 106, 264 111, 274 118" />
          </g>
        </g>
      </g>

      {/* the cheese it is nibbling, held in both paws */}
      <g className="rl-cheese">
        <path d="M200 142 L 246 122 L 246 152 Z" fill="url(#rl-cheese)" stroke="#d58a10" strokeWidth="1.5" strokeLinejoin="round" />
        <path d="M200 142 L 246 122 L 246 129 L 206 146 Z" fill="#fff1a8" opacity="0.8" />
        <circle cx="228" cy="140" r="3.6" fill="#e39a14" /><circle cx="238" cy="132" r="2.6" fill="#e39a14" /><circle cx="216" cy="146" r="2.2" fill="#e39a14" />
        <path d="M246 122 q-5 5 -2 9 q-5 3 -1 8" fill="none" stroke="#fff6cf" strokeWidth="2" strokeLinecap="round" opacity="0.9" />
      </g>
      <g>
        <path d="M168 128 C 182 144, 196 146, 208 140" fill="none" stroke="#847e77" strokeWidth="12" strokeLinecap="round" />
        <ellipse cx="212" cy="140" rx="7.5" ry="6.5" fill="#e8b0ab" />
        <path d="M209 136 l-2 -4 M213 135 l0 -5 M217 137 l2 -4" stroke="#e8b0ab" strokeWidth="3" strokeLinecap="round" />
        <path d="M176 134 C 192 152, 214 154, 232 150" fill="none" stroke="#8d8780" strokeWidth="11" strokeLinecap="round" />
        <ellipse cx="236" cy="148" rx="7" ry="6" fill="#e8b0ab" />
        <path d="M233 144 l-1 -4 M237 143 l1 -5 M241 145 l3 -3" stroke="#e8b0ab" strokeWidth="3" strokeLinecap="round" />
      </g>
    </svg>
  );
}
