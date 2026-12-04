import React, { useCallback, useEffect, useState } from 'react';
import { play } from '../game/audio';

// A storybook intro made of paper cut-outs. Shown to first-time players; replayable from the menu.

const SCENE_SECS = 4.6;

/** Wraps shapes so they look like torn paper with a drop shadow. */
function Cut({ children, anim = 'up', delay = 0, className = '' }) {
  return (
    <g className={`cut ${anim} ${className}`} style={{ animationDelay: `${delay}s` }} filter="url(#paper-shadow)">
      <g filter="url(#paper-rough)">{children}</g>
    </g>
  );
}

function Rat({ x, y, s = 1, color = '#8d8d96', flip = false, className = '' }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -s : s} ${s})`}>
      <g className={className}>
        <path d="M-66 8 C-120 -4 -150 40 -196 26" stroke="#e8a5a5" strokeWidth="8" fill="none" strokeLinecap="round" />
        <ellipse cx="-30" cy="38" rx="17" ry="8" fill="#e8a5a5" />
        <ellipse cx="38" cy="38" rx="15" ry="8" fill="#e8a5a5" />
        <ellipse cx="0" cy="0" rx="72" ry="42" fill={color} />
        <ellipse cx="62" cy="-10" rx="42" ry="32" fill={color} />
        <path d="M92 -22 L134 -2 L94 14 Z" fill={color} />
        <circle cx="133" cy="-2" r="8" fill="#f28fa0" />
        <ellipse cx="46" cy="-42" rx="17" ry="21" fill={color} />
        <ellipse cx="46" cy="-40" rx="9" ry="12" fill="#f2b6c0" />
        <circle cx="82" cy="-16" r="7" fill="#111" />
        <circle cx="84" cy="-18" r="2.5" fill="#fff" />
      </g>
    </g>
  );
}

function Cheese({ x, y, s = 1 }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M0 0 L180 -70 L180 40 L0 40 Z" fill="#ffcc33" />
      <path d="M0 0 L180 -70 L200 -60 L22 6 Z" fill="#ffe27a" />
      <circle cx="60" cy="20" r="11" fill="#e6a817" />
      <circle cx="120" cy="-8" r="15" fill="#e6a817" />
      <circle cx="150" cy="24" r="8" fill="#e6a817" />
    </g>
  );
}

const SCENES = [
  {
    text: 'Midnight. The whole house is fast asleep…',
    bg: '#1d2a52',
    art: (
      <>
        {Array.from({ length: 26 }, (_, i) => (
          <circle key={i} className="twinkle" style={{ animationDelay: `${(i % 7) * 0.3}s` }} cx={(i * 397 + (i % 5) * 131 + (i * i * 17) % 90) % 1600} cy={30 + ((i * i * 53 + i * 31) % 330)} r={2 + (i % 3)} fill="#fff6d8" />
        ))}
        <Cut anim="drop" delay={0.1}><circle cx="1290" cy="190" r="95" fill="#f6e8c3" /><circle cx="1255" cy="170" r="18" fill="#e5d3a6" /><circle cx="1320" cy="225" r="12" fill="#e5d3a6" /></Cut>
        <Cut anim="drift" delay={0.2}><path d="M180 200 q40 -60 100 -20 q50 -40 100 10 q50 0 40 50 h-260 q-30 -30 20 -40z" fill="#f4f0e6" /></Cut>
        <Cut anim="up" delay={0.3}><path d="M0 760 Q 300 600 700 700 T 1600 650 V900 H0Z" fill="#14204a" /></Cut>
        <Cut anim="up" delay={0.5}>
          <rect x="560" y="400" width="480" height="380" fill="#c4a77d" />
          <path d="M520 410 L800 220 L1080 410 Z" fill="#7a3b2e" />
          <rect x="900" y="250" width="50" height="110" fill="#5a2a20" />
          <rect x="740" y="620" width="110" height="160" fill="#6b4226" />
          <rect className="lamp-off" x="610" y="470" width="100" height="90" fill="#ffd56b" />
          <rect x="900" y="470" width="100" height="90" fill="#2a3350" />
        </Cut>
        <Cut anim="up" delay={0.7}><path d="M0 820 Q 400 740 900 800 T 1600 780 V900 H0Z" fill="#0c1430" /></Cut>
      </>
    ),
  },
  {
    text: '…except for the rats. And tonight, they are STARVING.',
    bg: '#5a3d2b',
    art: (
      <>
        {Array.from({ length: 8 }, (_, row) => (
          <g key={row} opacity="0.25">
            {Array.from({ length: 9 }, (_, c) => (
              <rect key={c} x={(c * 200) + (row % 2 ? 100 : 0) - 60} y={row * 110} width="190" height="100" fill="none" stroke="#2e1d12" strokeWidth="6" />
            ))}
          </g>
        ))}
        <Cut anim="pop" delay={0.1}><ellipse cx="800" cy="450" rx="430" ry="290" fill="#140b06" /></Cut>
        <Cut anim="peek" delay={0.6}><Rat x={590} y={520} s={1.1} color="#8a6446" /></Cut>
        <Cut anim="peek" delay={0.9}><Rat x={1010} y={510} s={1.15} color="#e9e4dc" flip /></Cut>
        <Cut anim="peek" delay={1.2}><Rat x={800} y={600} s={1.3} /></Cut>
        <Cut anim="wobble" delay={1.8}>
          <rect x="1080" y="190" width="380" height="110" rx="14" fill="#fff6e0" transform="rotate(-6 1270 245)" />
          <text x="1270" y="262" textAnchor="middle" fontSize="64" fontWeight="900" fill="#c0392b" transform="rotate(-6 1270 245)" fontFamily="Trebuchet MS, sans-serif">GRRUMBLE</text>
        </Cut>
      </>
    ),
  },
  {
    text: 'Beyond the hole lies the kitchen. Full of food…',
    bg: '#e8d9b8',
    art: (
      <>
        <Cut anim="up" delay={0}>
          {Array.from({ length: 16 }, (_, i) => <rect key={i} x={i * 100} y={640} width="100" height="260" fill={i % 2 ? '#d9c7a1' : '#f4ead6'} />)}
        </Cut>
        <Cut anim="drop" delay={0.2}>
          <rect x="980" y="120" width="380" height="560" rx="20" fill="#dfe6ea" />
          <rect x="1000" y="140" width="340" height="150" rx="10" fill="#cfd8de" />
        </Cut>
        <Cut anim="pop" delay={0.8}><rect x="1000" y="310" width="340" height="350" rx="10" fill="#fff4c2" /><Cheese x={1050} y={520} s={1.1} /><circle cx="1260" cy="420" r="38" fill="#e53935" /><rect x="1060" y="360" width="60" height="110" rx="8" fill="#fafafa" /></Cut>
        <Cut anim="swing" delay={0.6} className="fridge-door"><rect x="1340" y="310" width="220" height="350" rx="12" fill="#c4ccd3" /><rect x="1500" y="420" width="16" height="120" rx="6" fill="#8e99a3" /></Cut>
        <Cut anim="up" delay={0.5}>
          <ellipse cx="480" cy="560" rx="200" ry="80" fill="#b07a3c" />
          <circle cx="400" cy="500" r="50" fill="#e53935" /><circle cx="490" cy="480" r="55" fill="#7cb342" />
          <path d="M520 520 q60 -90 120 -10" stroke="#fdd835" strokeWidth="40" fill="none" strokeLinecap="round" />
          <circle cx="560" cy="510" r="36" fill="#8e44ad" />
        </Cut>
        <Cut anim="peek" delay={1.3}><Rat x={180} y={780} s={0.7} /></Cut>
        <Cut anim="pop" delay={1.6}><text x="230" y="660" fontSize="80">❗</text></Cut>
      </>
    ),
  },
  {
    text: '…and full of danger. The human sets traps. The cat prowls.',
    bg: '#3b1f1a',
    art: (
      <>
        <Cut anim="slide" delay={0.1}>
          <rect x="1050" y="60" width="200" height="560" rx="40" fill="#4f6fb3" />
          <rect x="1270" y="60" width="200" height="560" rx="40" fill="#5d7dc3" />
          <ellipse cx="1150" cy="650" rx="150" ry="60" fill="#d0506b" />
          <ellipse cx="1370" cy="650" rx="150" ry="60" fill="#d0506b" />
        </Cut>
        <Cut anim="up" delay={0.6} className="raise">
          <rect x="300" y="690" width="420" height="90" rx="10" fill="#c99a5b" />
          <g className="snap-bar"><rect x="330" y="640" width="160" height="16" fill="#9aa3ab" /><rect x="330" y="640" width="16" height="70" fill="#9aa3ab" /></g>
          <path d="M560 690 L660 640 L660 690 Z" fill="#ffcc33" />
        </Cut>
        <Cut anim="pop" delay={1.4}>
          <circle cx="760" cy="300" r="150" fill="#e8923a" />
          <path d="M640 210 L660 90 L740 180 Z" fill="#e8923a" /><path d="M880 210 L860 90 L780 180 Z" fill="#e8923a" />
          <ellipse className="cat-eye" cx="705" cy="290" rx="30" ry="20" fill="#b6ff5c" /><ellipse className="cat-eye" cx="815" cy="290" rx="30" ry="20" fill="#b6ff5c" />
          <ellipse cx="705" cy="290" rx="6" ry="18" fill="#111" /><ellipse cx="815" cy="290" rx="6" ry="18" fill="#111" />
          <path d="M745 345 L775 345 L760 365 Z" fill="#f28fa0" />
        </Cut>
      </>
    ),
  },
  {
    text: 'Sneak. Steal. Dig tunnels. Work together — or go it alone.',
    bg: '#f2c14e',
    art: (
      <>
        <Cut anim="up" delay={0}><path d="M0 720 H1600 V900 H0Z" fill="#c98f2a" /><path d="M120 820 C 500 700 900 900 1500 780" stroke="#6b4226" strokeWidth="14" strokeDasharray="30 22" fill="none" /></Cut>
        <g className="march">
          <Cut anim="up" delay={0.3}><Cheese x={480} y={508} s={2.3} /></Cut>
          <Cut anim="up" delay={0.5}><Rat x={520} y={640} s={0.85} color="#8a6446" /></Cut>
          <Cut anim="up" delay={0.7}><Rat x={760} y={650} s={0.85} /></Cut>
          <Cut anim="up" delay={0.9}><Rat x={1000} y={640} s={0.85} color="#e9e4dc" /></Cut>
        </g>
        <Cut anim="pop" delay={1.5}><circle cx="1400" cy="740" r="90" fill="#1a0f08" /><text x="1400" y="620" textAnchor="middle" fontSize="40" fontWeight="900" fill="#3b2412" fontFamily="Trebuchet MS, sans-serif">NEST</text></Cut>
      </>
    ),
  },
];

const TITLE = 'RAT IN A KITCHEN';

export default function PaperIntro({ onDone }) {
  const [i, setI] = useState(0);
  const isTitle = i >= SCENES.length;

  const next = useCallback(() => {
    if (isTitle) onDone();
    else setI((n) => n + 1);
  }, [isTitle, onDone]);

  useEffect(() => {
    play(isTitle ? 'stamp' : 'paper');
    if (isTitle) return undefined;
    const t = setTimeout(() => setI((n) => n + 1), SCENE_SECS * 1000);
    return () => clearTimeout(t);
  }, [i, isTitle]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.code === 'Escape') onDone();
      else next();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [next, onDone]);

  const scene = SCENES[i];
  return (
    <div className="paper-intro" onClick={next}>
      <svg width="0" height="0" style={{ position: 'absolute' }}>
        <defs>
          <filter id="paper-rough">
            <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="3" seed="7" />
            <feDisplacementMap in="SourceGraphic" scale="7" />
          </filter>
          <filter id="paper-shadow" x="-10%" y="-10%" width="130%" height="130%">
            <feDropShadow dx="5" dy="8" stdDeviation="4" floodColor="#000" floodOpacity="0.35" />
          </filter>
          <filter id="paper-grain">
            <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="3" />
            <feColorMatrix values="0 0 0 0 0.3  0 0 0 0 0.22  0 0 0 0 0.12  0 0 0 0.16 0" />
          </filter>
        </defs>
      </svg>

      <div key={i} className="page">
        <svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" className="page-art">
          {isTitle ? (
            <>
              <rect width="1600" height="900" fill="#e9dcc0" />
              <Cut anim="drop" delay={0.1}><rect x="200" y="200" width="1200" height="420" rx="24" fill="#fff8ec" transform="rotate(-2 800 410)" /></Cut>
              {TITLE.split('').map((ch, k) => (
                ch === ' ' ? null : (
                  <Cut key={k} anim="stamp" delay={0.25 + k * 0.07}>
                    <text x={290 + k * 68} y={460} fontSize="120" fontWeight="900" textAnchor="middle" fill={k < 3 ? '#c0392b' : '#2b1d12'} fontFamily="Trebuchet MS, Arial Black, sans-serif" transform={`rotate(${((k * 37) % 9) - 4} ${290 + k * 68} 420)`}>{ch}</text>
                  </Cut>
                )
              ))}
              <Cut anim="peek" delay={1.6}><Rat x={1250} y={230} s={0.75} /></Cut>
              <Cut anim="drop" delay={1.9}><Cheese x={300} y={170} s={0.6} /></Cut>
            </>
          ) : (
            <>
              <rect width="1600" height="900" fill={scene.bg} />
              {scene.art}
            </>
          )}
          <rect width="1600" height="900" filter="url(#paper-grain)" pointerEvents="none" />
        </svg>
        <div className="strip">
          {isTitle ? <span className="start-hint">Click or press any key to begin the heist</span> : scene.text}
        </div>
      </div>

      <div className="intro-dots">
        {[...SCENES, null].map((_, k) => <span key={k} className={k === i ? 'on' : ''} />)}
      </div>
      <button className="skip" onClick={(e) => { e.stopPropagation(); onDone(); }}>Skip ▸▸</button>
    </div>
  );
}
