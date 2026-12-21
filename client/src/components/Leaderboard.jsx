import React, { useEffect, useState } from 'react';
import { leaderboard } from '../api';
import { LEVELS } from '../game/levels';
import { MODES } from '../game/constants';
import { Icon, Rich } from '../ui/Icon';

export default function Leaderboard({ onBack }) {
  const [level, setLevel] = useState(0);
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    setRows(null);
    setErr('');
    leaderboard(level || null).then(setRows).catch(() => setErr('Leaderboard needs the server running.'));
  }, [level]);

  return (
    <div className="screen">
      <div className="topbar">
        <button className="btn" onClick={onBack}>← Back</button>
        <h2><Icon n="trophy" /> Leaderboard</h2>
        <span />
      </div>
      <div className="card">
        <div className="tabs">
          <button className={level === 0 ? 'on' : ''} onClick={() => setLevel(0)}>Overall</button>
          {LEVELS.map((l) => (
            <button key={l.n} className={level === l.n ? 'on' : ''} onClick={() => setLevel(l.n)}>L{l.n}</button>
          ))}
        </div>
        {err && <div className="error">{err}</div>}
        {!err && !rows && <div className="muted">Loading…</div>}
        {rows && !rows.length && <div className="muted">No winners yet. Be the first rat on the board!</div>}
        {rows && rows.length > 0 && (
          <table className="board">
            <thead>
              <tr><th>#</th><th>Rat</th><th>{level ? 'Score' : 'Total best'}</th><th><Icon n="star" /></th><th>{level ? 'Mode' : 'Reached'}</th></tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  <td>{['medal1', 'medal2', 'medal3'][i] ? <Icon n={['medal1', 'medal2', 'medal3'][i]} /> : i + 1}</td>
                  <td>{r.name}</td>
                  <td>{r.score}</td>
                  <td>{r.stars}</td>
                  <td>{level ? MODES[r.mode]?.label : `Level ${r.level}`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
