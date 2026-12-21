import React, { useEffect, useState } from 'react';
import { LEVELS } from '../game/levels';
import { Icon, Rich } from '../ui/Icon';
import { connect, send, leave, subscribe, session } from '../net/online';

const randomName = () => `Rat${Math.floor(100 + Math.random() * 900)}`;

export default function Lobby({ player, onBack }) {
  const [name, setName] = useState(() => (player?.name || localStorage.getItem('rik-name') || randomName()).slice(0, 14));
  const [code, setCode] = useState('');
  const [room, setRoom] = useState(session.code ? { ...session } : null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const unlocked = player?.unlockedLevel || 1;

  useEffect(() => subscribe((m, s) => {
    if (m.t === 'lobby' || m.t === 'you') setRoom(s.code ? { ...s, players: [...s.players] } : null);
    if (m.t === 'err') { setErr(m.msg); setBusy(false); }
    if (m.t === 'closed' || m.t === 'disconnected') { setRoom(null); if (s.err) setErr(s.err); setBusy(false); }
  }), []);

  const go = async (msg) => {
    setErr(''); setBusy(true);
    try { localStorage.setItem('rik-name', name); } catch { /* ignore */ }
    try { await connect(); send({ ...msg, name }); }
    catch { setErr('Could not reach the game server. Is it running?'); setBusy(false); }
  };
  const create = () => go({ t: 'create', size: 3 });
  const join = () => go({ t: 'join', code: code.trim() });
  const exit = () => { leave(); onBack(); };
  const copy = () => { navigator.clipboard?.writeText(room.code).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }).catch(() => {}); };

  if (!room) {
    return (
      <div className="screen lobby">
        <div className="topbar">
          <button className="btn" onClick={onBack}>← Back</button>
          <h2><Icon n="rat" /> Online Squad</h2>
          <span />
        </div>
        <div className="lobby-card">
          <label className="lobby-field">
            <span>Your name</span>
            <input value={name} maxLength={14} onChange={(e) => setName(e.target.value)} />
          </label>
          <div className="lobby-split">
            <div className="lobby-box">
              <h3>Host a room</h3>
              <p className="muted">You get a room code to share with up to 3 friends.</p>
              <button className="btn primary" disabled={busy || !name.trim()} onClick={create}>Create room</button>
            </div>
            <div className="lobby-or">or</div>
            <div className="lobby-box">
              <h3>Join a room</h3>
              <p className="muted">Type the code your friend gave you.</p>
              <input className="code-input" placeholder="RAT123" value={code} maxLength={6} spellCheck={false}
                onChange={(e) => setCode(e.target.value.toUpperCase())} onKeyDown={(e) => { if (e.key === 'Enter' && code.length === 6) join(); }} />
              <button className="btn primary" disabled={busy || code.length !== 6 || !name.trim()} onClick={join}>Join</button>
            </div>
          </div>
          {err && <div className="lobby-err"><Icon n="warn" /> {err}</div>}
        </div>
      </div>
    );
  }

  const seats = Array.from({ length: room.size }, (_, i) => {
    const slot = i === 0 ? 'p1' : `n${i}`;
    return { slot, p: room.players.find((p) => p.slot === slot) };
  });
  const humans = room.players.length;
  return (
    <div className="screen lobby">
      <div className="topbar">
        <button className="btn" onClick={exit}>← Leave room</button>
        <h2><Icon n="rat" /> Room</h2>
        <span />
      </div>
      <div className="lobby-card">
        <div className="room-code" onClick={copy} title="Click to copy">
          <small>ROOM CODE</small>
          <b>{room.code}</b>
          <em>{copied ? <><Icon n="check" /> copied</> : 'click to copy · share it with your friends'}</em>
        </div>
        <div className="seats">
          {seats.map(({ slot, p }) => (
            <div key={slot} className={`seat ${p ? 'human' : 'open'} ${p && p.slot === session.slot ? 'me' : ''}`}>
              <span className="seat-icon"><Icon n={p ? 'rat' : 'seat'} /></span>
              <span className="seat-name">{p ? p.name : 'Open seat'}</span>
              <small>{p ? (p.host ? 'HOST' : p.slot === session.slot ? 'YOU' : 'PLAYER') : 'waiting for a friend'}</small>
            </div>
          ))}
        </div>
        <p className="muted center">{humans} of {room.size} seats taken. Friends can still join after the night starts.</p>
        {session.host ? (
          <>
            <div className="lobby-row">
              <span>Squad size</span>
              {[2, 3, 4].map((n) => (
                <button key={n} className={`chip ${room.size === n ? 'on' : ''}`} disabled={n < humans}
                  onClick={() => send({ t: 'config', size: n, level: room.level })}>{n}</button>
              ))}
            </div>
            <div className="lobby-row wrap">
              <span>Night</span>
              {LEVELS.map((l) => (
                <button key={l.n} className={`chip ${room.level === l.n ? 'on' : ''}`} disabled={l.n > unlocked}
                  title={l.name} onClick={() => send({ t: 'config', size: room.size, level: l.n })}>{l.n > unlocked ? <Icon n="lock" /> : l.n}</button>
              ))}
            </div>
            <p className="muted center">Night {room.level}: {LEVELS[room.level - 1].name}</p>
            <button className="btn primary big" onClick={() => send({ t: 'start', level: room.level })}>Start night ▶</button>
          </>
        ) : (
          <p className="center waiting">Waiting for the host to start night {room.level}: {LEVELS[room.level - 1].name}…</p>
        )}
        {err && <div className="lobby-err"><Icon n="warn" /> {err}</div>}
      </div>
    </div>
  );
}
