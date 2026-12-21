import React, { useCallback, useEffect, useState } from 'react';
import { play } from '../game/audio';
import { narrate, stopVoice, isVoiceOn, setVoiceOn, voiceSupported } from '../game/voice';
import { INTRO_LINES, INTRO_SECS } from '../game/story';
import { Icon, Rich } from '../ui/Icon';
import { ICONS } from '../ui/icons';

// A storybook intro made of paper cut-outs. Shown to first-time players; replayable from the menu.

const SCENE_SECS = 4.6;

/** Caption whose words light up one by one, in time with the narrator. */
function Karaoke({ text, secs }) {
  const words = text.split(' ');
  const span = secs * 0.88;
  return (
    <>
      {words.map((w, k) => (
        <span key={k} className="kw" style={{ animationDelay: `${0.25 + (k / words.length) * span}s` }}>{w}</span>
      ))}
    </>
  );
}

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
        {[0, 1, 2, 3].map((k) => (
          <circle key={k} className="smoke" style={{ animationDelay: `${1.2 + k * 1.1}s` }} cx="925" cy="240" r="22" fill="#cfd3e6" />
        ))}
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
        <Cut anim="pop" delay={1.6}><g transform="translate(200 580) scale(3)" dangerouslySetInnerHTML={{ __html: ICONS.exclaim }} /></Cut>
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

// Page three: meet Roger. A paper cut-out in plaid pyjamas, round glasses and a greying beard.
const ROGER_SCENE = {
  text: '',
  bg: '#27324d',
  art: (
    <>
      <defs>
        <pattern id="pj-plaid" width="44" height="44" patternUnits="userSpaceOnUse">
          <rect width="44" height="44" fill="#1b5c66" />
          <rect width="15" height="44" fill="#134650" />
          <rect width="44" height="15" fill="#134650" />
          <rect x="28" width="3" height="44" fill="#dba836" />
          <rect y="28" width="44" height="3" fill="#dba836" />
        </pattern>
      </defs>
      <Cut anim="up" delay={0}><rect x="0" y="760" width="1600" height="140" fill="#1a2238" /></Cut>
      <Cut anim="drop" delay={0.2}>
        <rect x="150" y="150" width="300" height="420" fill="#101a33" />
        <rect x="170" y="170" width="120" height="180" fill="#f6e8c3" opacity="0.85" />
        <rect x="310" y="170" width="120" height="180" fill="#f6e8c3" opacity="0.85" />
        <circle cx="230" cy="240" r="38" fill="#fff6d8" />
      </Cut>
      <Cut anim="drop" delay={0.3}><rect x="1150" y="140" width="260" height="620" rx="12" fill="#6b4226" /><circle cx="1370" cy="470" r="14" fill="#e0b85a" /></Cut>
      <Cut anim="pop" delay={0.5}>
        <g transform="translate(800 0)">
          <ellipse cx="-45" cy="818" rx="62" ry="24" fill="#a4573d" />
          <ellipse cx="55" cy="818" rx="62" ry="24" fill="#a4573d" />
          <rect x="-95" y="560" width="80" height="250" rx="30" fill="url(#pj-plaid)" />
          <rect x="15" y="560" width="80" height="250" rx="30" fill="url(#pj-plaid)" />
          <rect x="-125" y="300" width="250" height="300" rx="52" fill="url(#pj-plaid)" />
          <rect x="-125" y="565" width="250" height="26" fill="#dba836" />
          <rect x="-182" y="318" width="64" height="270" rx="30" fill="url(#pj-plaid)" />
          <rect x="118" y="318" width="64" height="270" rx="30" fill="url(#pj-plaid)" />
          <circle cx="-150" cy="604" r="30" fill="#e3b497" />
          <circle cx="150" cy="604" r="30" fill="#e3b497" />
          <rect x="-26" y="262" width="52" height="56" fill="#e3b497" />
          <ellipse cx="0" cy="205" rx="96" ry="106" fill="#e8bb9d" />
          <path d="M-100 178 Q-84 78 0 74 Q86 78 100 178 Q60 126 0 130 Q-62 126 -100 178Z" fill="#a5a5a8" />
          <path d="M-86 248 Q0 400 86 248 Q60 316 0 322 Q-58 316 -86 248Z" fill="#8f8f93" />
          <path d="M-34 262 Q0 248 34 262 Q0 282 -34 262Z" fill="#8f8f93" />
          <circle cx="-38" cy="206" r="30" fill="none" stroke="#1c1c22" strokeWidth="6" />
          <circle cx="38" cy="206" r="30" fill="none" stroke="#1c1c22" strokeWidth="6" />
          <path d="M-8 204 Q0 196 8 204" stroke="#1c1c22" strokeWidth="5" fill="none" />
          <circle cx="-38" cy="208" r="8" fill="#6f8fa8" /><circle cx="38" cy="208" r="8" fill="#6f8fa8" />
          <circle cx="-38" cy="208" r="3.5" fill="#111" /><circle cx="38" cy="208" r="3.5" fill="#111" />
        </g>
      </Cut>
      <Cut anim="pop" delay={1.4}>
        <rect x="940" y="170" width="250" height="110" rx="24" fill="#fff6e0" transform="rotate(4 1065 225)" />
        <path d="M980 270 L950 330 L1030 280 Z" fill="#fff6e0" transform="rotate(4 1065 225)" />
        <text x="1065" y="244" textAnchor="middle" fontSize="48" fontWeight="900" fill="#2b1d12" transform="rotate(4 1065 225)" fontFamily="Trebuchet MS, sans-serif">zzz… hm?</text>
      </Cut>
      <Cut anim="peek" delay={1.8}><Rat x={330} y={830} s={0.5} /></Cut>
    </>
  ),
};
SCENES.splice(2, 0, ROGER_SCENE); // after the starving rats, before the kitchen
SCENES.forEach((sc, k) => { sc.text = INTRO_LINES[k]; });

const TITLE = 'RAT IN A KITCHEN';

export default function PaperIntro({ onDone }) {
  const [i, setI] = useState(0);
  const isTitle = i >= SCENES.length;

  const [voice, setVoice] = useState(isVoiceOn());
  const finish = useCallback(() => { stopVoice(); onDone(); }, [onDone]);

  const next = useCallback(() => {
    if (isTitle) finish();
    else { stopVoice(); setI((n) => n + 1); }
  }, [isTitle, finish]);

  // each page waits for its narration to finish (and for a minimum time), then turns
  useEffect(() => {
    play(isTitle ? 'stamp' : 'paper');
    if (isTitle) {
      // the title stamps in, then the studio credit is spoken as it appears
      const tc = setTimeout(() => narrate('A game by Perlevel.', { clip: 'perlevel' }), 1500);
      return () => clearTimeout(tc);
    }
    let minDone = false;
    let talkDone = false;
    let dead = false;
    const go = () => { if (!dead && minDone && talkDone) setI((n) => n + 1); };
    const t = setTimeout(() => { minDone = true; go(); }, SCENE_SECS * 1000);
    const started = narrate(INTRO_LINES[i], { clip: `intro-${i}`, onend: () => { talkDone = true; setTimeout(go, 450); } });
    if (!started) talkDone = true;
    return () => { dead = true; clearTimeout(t); };
  }, [i, isTitle]);

  useEffect(() => () => stopVoice(), []);

  useEffect(() => {
    const onKey = (e) => {
      if (e.code === 'Escape') finish();
      else next();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [next, finish]);

  const toggleVoice = (e) => {
    e.stopPropagation();
    setVoiceOn(!voice);
    setVoice(!voice);
  };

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

      <div key={i} className={`page kb-${i % 3}`}>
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
              <Cut anim="drop" delay={1.4}><text x="800" y="560" textAnchor="middle" fontSize="30" fontWeight="800" letterSpacing="14" fill="#8a7a5c" fontFamily="Trebuchet MS, sans-serif">A PERLEVEL GAME</text></Cut>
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
          {isTitle ? <span className="start-hint">Click or press any key to begin the heist</span> : <Karaoke text={scene.text} secs={INTRO_SECS[i] || SCENE_SECS} />}
        </div>
      </div>
      <div className="intro-dust" aria-hidden="true" />
      <div className="intro-vignette" aria-hidden="true" />
      <div className="intro-bar top" aria-hidden="true" />
      <div className="intro-bar bottom" aria-hidden="true" />
      {!isTitle && <div key={`p${i}`} className="intro-progress" style={{ animationDuration: `${INTRO_SECS[i] || SCENE_SECS}s` }} aria-hidden="true" />}

      <div className="intro-dots">
        {[...SCENES, null].map((_, k) => <span key={k} className={k === i ? 'on' : ''} />)}
      </div>
      {voiceSupported && <button className="skip voice-btn" onClick={toggleVoice} title="Narration">{voice ? <><Icon n="talk" /> Voice on</> : <><Icon n="talk-off" /> Voice off</>}</button>}
      <button className="skip" onClick={(e) => { e.stopPropagation(); finish(); }}>Skip ▸▸</button>
    </div>
  );
}
