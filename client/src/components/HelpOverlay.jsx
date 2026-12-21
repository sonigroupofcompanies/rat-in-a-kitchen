import React from 'react';

const ROWS = (mode) => {
  const p1 = [
    ['Look around', 'Mouse / touchpad   (click the game first)'],
    ['Walk forward / back / sideways', 'W  S  A  D'],
    ['Turn without a mouse', '←  →   or two-finger swipe'],
    ['Sprint', 'Shift   (uses stamina)'],
    ['Grab food (one press)', 'E   or left click'],
    ['Pick up · help carry · free a friend · drop · knock a counter item off', 'E'],
    ['Dig a tunnel (wall or floor)', 'hold Q   or right click'],
    ['Hide in a hole / pick exit', 'Q at a hole, then A / D, E to pop out'],
  ];
  const general = [
    ['Rat view ↔ overhead map', 'V'],
    ['Fullscreen', 'F'],
    ['Controls (this screen)', 'H'],
    ['Climb the table leg, towel, cord or drawers · jump down', 'C'],
    ['Hold: gnaw into wood or plastic for a hideout · baseboard tunnel', 'G'],
    ['Pause / free the mouse · sensitivity', 'Esc'],
  ];
  const p2 = [
    ['P2 walk / turn', '↑ ↓ / ← →'],
    ['P2 sprint', 'Right Ctrl  or  \''],
    ['P2 steal · help', 'Enter'],
    ['P2 dig · hole', 'Right Shift'],
  ];
  return [['Your rat', p1], ...(mode === 'coop' ? [['Player 2', p2]] : []), ['Game', general]];
};

const TIPS = [
  '🌙 Lights off = human asleep. Lights on = they patrol — the yellow cone is what they see.',
  '💡 Food delivered while the lights are on is worth 1.5×.',
  '🪑 Under the table nobody can see you — and the cat can’t follow.',
  '🕳️ Every tunnel you dig connects to the nest: drop food in any hole.',
  '😠 Noise (fridge, microwave, digging, sensors) fills the suspicion meter and wakes the human.',
  '🤝 Two rats steal faster, break locks, and carry heavy food at full speed.',
];

export default function HelpOverlay({ mode, onClose }) {
  return (
    <div className="overlay help" onClick={onClose}>
      <div className="help-card" onClick={(e) => e.stopPropagation()}>
        <h2>How to be a rat</h2>
        <div className="help-cols">
          <div>
            {ROWS(mode).map(([title, rows]) => (
              <div key={title} className="help-group">
                <h4>{title}</h4>
                {rows.map(([what, keys]) => (
                  <div key={what} className="help-row"><span>{what}</span><kbd>{keys}</kbd></div>
                ))}
              </div>
            ))}
          </div>
          <div className="help-tips">
            <h4>Rat wisdom</h4>
            {TIPS.map((t) => <p key={t}>{t}</p>)}
          </div>
        </div>
        <button className="btn primary" onClick={onClose}>Back to the heist (H)</button>
      </div>
    </div>
  );
}
