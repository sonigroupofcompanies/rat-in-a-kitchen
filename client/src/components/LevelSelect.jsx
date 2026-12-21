import React from 'react';
import { LEVELS } from '../game/levels';
import { MODES } from '../game/constants';
import { Icon, Rich } from '../ui/Icon';

export default function LevelSelect({ player, mode, onPick, onBack }) {
  const unlocked = player?.unlockedLevel || 1;
  return (
    <div className="screen">
      <div className="topbar">
        <button className="btn" onClick={onBack}>← Back</button>
        <h2>Pick a night · {MODES[mode].label}</h2>
        <span />
      </div>
      <div className="levels">
        {LEVELS.map((l) => {
          const locked = l.n > unlocked;
          const best = player?.best?.[l.n];
          const target = Math.round((l.target * MODES[mode].targetMul) / 5) * 5;
          return (
            <button key={l.n} className={`level ${locked ? 'locked' : ''}`} disabled={locked} onClick={() => onPick(l.n)}>
              <div className="level-n">{locked ? <Icon n="lock" /> : l.n}</div>
              <div className="level-name">{l.name}</div>
              <div className="level-stats">
                <span title="Human awake"><Icon n="bulb" /> {Math.round(l.awake * 100)}% awake</span>
                <span title="Time"><Icon n="timer" /> {l.duration}s</span>
                <span title="Target"><Icon n="cheese" /> {target}</span>
              </div>
              <div className="level-tags">
                {l.snap > 0 && <span><Icon n="trap" />×{l.snap}</span>}
                {l.glue > 0 && <span><Icon n="glue" />×{l.glue}</span>}
                {l.locked > 0 && <span><Icon n="lock" />×{l.locked}</span>}
                {l.sensors > 0 && <span><Icon n="siren" />×{l.sensors}</span>}
                {l.cat && <span><Icon n="cat" /></span>}
                {l.n >= 3 && <span title="The human has a pellet gun"><Icon n="pistol" /></span>}
                <span title={`You can dig ${l.digs} new tunnel${l.digs === 1 ? '' : 's'} this night`}><Icon n="pickaxe" />×{l.digs}</span>
              </div>
              <div className="stars">{[1, 2, 3].map((s) => <Icon key={s} n={best?.stars >= s ? 'star' : 'star-o'} />)}</div>
              {best?.score > 0 && <div className="best">Best {best.score}</div>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
