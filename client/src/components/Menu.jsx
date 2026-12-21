import React, { useEffect, useState } from 'react';
import { login, serverStatus } from '../api';
import { MODES } from '../game/constants';
import RatLogo from './RatLogo';

export default function Menu({ player, setPlayer, mode, setMode, onPlay, onHowTo, onBoard, onLogout, onIntro }) {
  const [name, setName] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(null);

  useEffect(() => { serverStatus().then(setStatus); }, []);

  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    if (name.trim().length < 2) return setErr('Pick a rat name with at least 2 letters');
    setBusy(true);
    try { setPlayer(await login(name.trim())); } catch (e2) { setErr(e2.message); }
    setBusy(false);
  };

  return (
    <div className="screen menu">
      <div className="title">
        <div className="title-rat"><RatLogo /></div>
        <h1>Rat in a Kitchen</h1>
        <p className="tagline">Sneak out of the hole. Raid the fridge. Don&apos;t get stomped.</p>
      </div>

      {!player ? (
        <form className="card login" onSubmit={submit}>
          <label htmlFor="name">What&apos;s your rat called?</label>
          <div className="row">
            <input id="name" autoFocus maxLength={20} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Captain Cheddar" />
            <button className="btn primary" disabled={busy}>{busy ? '...' : 'Enter the nest'}</button>
          </div>
          {err && <div className="error">{err}</div>}
        </form>
      ) : (
        <div className="card">
          <div className="welcome">
            Welcome back, <b>{player.name}</b> · Level {player.unlockedLevel} unlocked · ⭐ {Object.values(player.best || {}).reduce((s, b) => s + (b.stars || 0), 0)}
            <button className="link" onClick={onLogout}>switch rat</button>
          </div>
          <h3>Choose how to play</h3>
          <div className="modes">
            {Object.entries(MODES).map(([k, m]) => (
              <button key={k} className={`mode ${mode === k ? 'on' : ''}`} onClick={() => setMode(k)}>
                <div className="mode-icon">{k === 'solo' ? '🐀' : k === 'online' ? '🌐🐀🌐' : '🐀🎮🐀'}</div>
                <div className="mode-name">{m.label}</div>
                <div className="mode-desc">{m.desc}</div>
              </button>
            ))}
          </div>
          <button className="btn primary big" onClick={onPlay}>Play ▶</button>
        </div>
      )}

      <div className="menu-links">
        <button className="btn" onClick={onIntro}>🎬 Watch intro</button>
        <button className="btn" onClick={onHowTo}>📖 How to play</button>
        <button className="btn" onClick={onBoard}>🏆 Leaderboard</button>
      </div>
      <div className="studio-credit"><span>A game by</span> <b>Perlevel</b></div>
      <div className="status">
        {status == null ? 'Checking server…' : status.ok
          ? status.db === 'mongodb' ? '🟢 Online · progress saved to MongoDB' : '🟡 Server online · MongoDB not connected (progress kept in memory)'
          : '🔴 Server offline · progress saved in this browser only'}
      </div>
    </div>
  );
}
