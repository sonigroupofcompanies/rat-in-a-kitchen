import React, { useEffect, useRef, useState } from 'react';
import { Game } from '../game/engine';
import { drawMinimap as render2d } from '../game/minimap';
import { createRenderer3D } from '../game/render3d';
import { createInput } from '../game/input';
import { play, isMuted, setMuted } from '../game/audio';
import { WIDTH, HEIGHT, MODES, TILE } from '../game/constants';
import { narrate, bark, stopVoice, isVoiceOn, setVoiceOn, voiceSupported } from '../game/voice';
import { STORY, NARRATOR, LOSE_LINES } from '../game/story';
import { LEVELS } from '../game/levels';
import { FOOD } from '../game/food';
import { hintFor, compassTo, awarenessOf } from '../game/hints';
import { Icon, Rich } from '../ui/Icon';
import { session, subscribe, send, sendRaw } from '../net/online';
import { snapshotGame, createGuestSync, createInputSender, createRemoteInputs, seatsFor } from '../net/netsync';
import HelpOverlay from './HelpOverlay';
import TunnelMap from './TunnelMap';

function loadSettings() {
  try { return { sens: 1, invertY: false, ...JSON.parse(localStorage.getItem('rik-controls') || '{}') }; } catch { return { sens: 1, invertY: false }; }
}

const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
// The title card stays up long enough to read (and hear) the night's story
const introSecsFor = (n) => Math.max(7, 3 + ((STORY[n] && STORY[n].story.split(' ').length) || 10) * 0.42);

export function toggleFullscreen() {
  try {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen?.({ navigationUI: 'hide' });
  } catch { /* not allowed here */ }
}

export default function GameScreen({ levelNum, mode, online, onFinish, onRetry, onNext, onQuit }) {
  const isOnline = mode === 'online';
  const isGuest = isOnline && !session.host;
  const mySlot = isOnline ? session.slot || 'p1' : 'p1';
  const [netMsg, setNetMsg] = useState(null);
  const canvasRef = useRef(null);
  const miniRef = useRef(null);
  const gameRef = useRef(null);
  const pausedRef = useRef(false);
  const helpRef = useRef(false);
  // online: a fixed, unskippable title card (the host waits a second longer so nobody starts exposed)
  const introRef = useRef(isOnline ? (online?.late ? 0 : isGuest ? 4.5 : 5.5) : introSecsFor(levelNum));
  const narrDoneRef = useRef(false);
  const [voiceOn, setVoice] = useState(isVoiceOn());
  const viewModeRef = useRef('rat');
  const [hud, setHud] = useState(null);
  const [toasts, setToasts] = useState([]);
  const [paused, setPaused] = useState(false);
  const [help, setHelp] = useState(false);
  const [intro, setIntro] = useState(!(isOnline && online?.late));
  const [result, setResult] = useState(null);
  const [muted, setMute] = useState(isMuted());
  const [viewMode, setViewMode] = useState('rat');
  const [flash, setFlash] = useState(0);
  const [locked, setLocked] = useState(false);
  const [settings, setSettingsState] = useState(loadSettings);
  const settingsRef = useRef(settings);
  const setSettings = (patch) => {
    const next = { ...settingsRef.current, ...patch };
    settingsRef.current = next;
    setSettingsState(next);
    try { localStorage.setItem('rik-controls', JSON.stringify(next)); } catch { /* ignore */ }
  };
  const level = LEVELS[levelNum - 1];

  const setPause = (v) => { pausedRef.current = v; setPaused(v); if (v) stopVoice(); };
  const setHelpOpen = (v) => { helpRef.current = v; setHelp(v); };
  const endIntro = () => { introRef.current = 0; setIntro(false); stopVoice(); };
  const toggleView = () => { viewModeRef.current = viewModeRef.current === 'rat' ? 'top' : 'rat'; setViewMode(viewModeRef.current); };

  useEffect(() => {
    const mini = miniRef.current.getContext('2d');
    const cv = canvasRef.current;
    const r3d = createRenderer3D(cv);
    const pushToast = (text, secs) => {
      if (/^(😱|🐈)/.test(text)) return; // the warning pill already says it
      const id = Math.random();
      setToasts((t) => (t.some((x) => x.text === text) ? t : [...t.slice(-1), { id, text }]));
      setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), (secs || 3) * 1000);
    };
    const evBuf = []; // online host: events to forward to the guests with the next snapshot
    const onEvent = (ev) => {
      if (isOnline && !isGuest) evBuf.push(ev);
      if (ev.type === 'sfx') {
        play(ev.name);
        if (ev.name === 'caught' || ev.name === 'snap') setFlash((f) => f + 1);
      } else if (ev.type === 'toast') {
        pushToast(ev.text, ev.secs);
      } else if (ev.type === 'say') {
        // Roger's barks, quieter the further he is from the rats
        if (introRef.current <= 0) bark(ev.text, Math.max(0.35, 1 - (ev.d / (TILE * 16)) * 0.65));
      } else if (ev.type === 'over') {
        setResult(ev.result);
        readOutro(ev.result);
        if (document.pointerLockElement) document.exitPointerLock();
        onFinish(ev.result);
      }
    };
    let alive = true;
    const readAll = (lines, i = 0) => {
      if (!alive || i >= lines.length) return;
      narrate(lines[i].text, { clip: lines[i].clip, onend: () => setTimeout(() => readAll(lines, i + 1), 400) });
    };
    const readOutro = (res) => {
      const st = STORY[levelNum];
      if (!st) return;
      if (res.won) readAll([{ text: st.win, clip: `win-${levelNum}` }, ...(st.ending || []).map((text, k) => ({ text, clip: `ending-${k}` }))]);
      else {
        const k = Math.floor(Math.random() * LOSE_LINES.length);
        readAll([{ text: LOSE_LINES[k], clip: `lose-${k}` }]);
      }
    };
    const roster = isOnline ? (online?.players || session.players) : null;
    const squad = isOnline ? (online?.size || session.size) : undefined;
    const game = new Game({ levelNum, mode, onEvent, ...(isOnline ? { squad, ...seatsFor(roster, squad) } : {}) });
    game.localSlot = mySlot;
    gameRef.current = game;
    const input = createInput('solo');
    // one camera per human player; yaw/pitch = where the camera looks, W walks that way
    const views = [{ slot: mySlot, yaw: 0, pitch: 0.05 }];
    if (import.meta.env.DEV) { window.__game = game; window.__views = views; window.__r3d = r3d; }

    // ---- Mouse / touchpad camera ----
    // Click the game to capture the pointer, then just move the mouse (or slide on the touchpad) to look.
    // Without capture: drag to look, or two-finger swipe on a touchpad. Left click = E, right click = Q.
    const look = (v, dx, dy) => {
      const k = settingsRef.current.sens;
      v.yaw += dx * 0.0026 * k;
      v.pitch = Math.max(-0.5, Math.min(0.75, v.pitch - dy * 0.0022 * k * (settingsRef.current.invertY ? -1 : 1)));
    };
    const mouseBtn = { actHeld: false, actP: false, digHeld: false, digP: false };
    let drag = null;
    const viewAt = (clientX) => {
      const rect = cv.getBoundingClientRect();
      return views.length > 1 && clientX - rect.left > rect.width / 2 ? views[1] : views[0];
    };
    const playing = () => viewModeRef.current === 'rat' && introRef.current <= 0 && !pausedRef.current && !helpRef.current;
    const down = (e) => {
      if (introRef.current > 0) return;
      if (document.pointerLockElement === cv) {
        if (e.button === 0) { mouseBtn.actHeld = true; mouseBtn.actP = true; }
        if (e.button === 2) { mouseBtn.digHeld = true; mouseBtn.digP = true; }
        return;
      }
      if (viewModeRef.current !== 'rat') return;
      if (cv.requestPointerLock) {
        try {
          const p = cv.requestPointerLock({ unadjustedMovement: true });
          if (p && p.catch) p.catch(() => { try { cv.requestPointerLock(); } catch { /* drag instead */ } });
        } catch { /* drag instead */ }
      }
      drag = { x: e.clientX, y: e.clientY };
    };
    const move = (e) => {
      if (document.pointerLockElement === cv) {
        if (playing()) look(views[0], e.movementX, e.movementY);
        return;
      }
      if (!drag || !playing()) return;
      look(viewAt(e.clientX), (e.clientX - drag.x) * 2, (e.clientY - drag.y) * 2);
      drag = { x: e.clientX, y: e.clientY };
    };
    const up = (e) => {
      drag = null;
      if (e.button === 0) mouseBtn.actHeld = false;
      if (e.button === 2) mouseBtn.digHeld = false;
    };
    const wheel = (e) => {
      if (e.ctrlKey || !playing()) return; // ctrl+wheel = pinch zoom, leave it alone
      e.preventDefault();
      // touchpad two-finger swipe (or mouse wheel) turns the camera
      look(viewAt(e.clientX), e.deltaX * 1.2, e.deltaY * 0.8);
    };
    const noMenu = (e) => e.preventDefault();
    const lockChange = () => {
      const on = document.pointerLockElement === cv;
      setLocked(on);
      if (!on) Object.assign(mouseBtn, { actHeld: false, digHeld: false });
      if (!on && !game.over && introRef.current <= 0 && !helpRef.current) setPause(true); // Esc frees the mouse → pause
    };
    cv.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    cv.addEventListener('wheel', wheel, { passive: false });
    cv.addEventListener('contextmenu', noMenu);
    document.addEventListener('pointerlockchange', lockChange);

    // Rat view: WASD walk relative to the camera (A/D strafe). Arrows ←/→ turn the camera.
    const toRatControls = (inp, v, rat, dt) => {
      if (!inp || !rat) return inp;
      if (viewModeRef.current === 'top') return inp;
      v.yaw += (inp.turn || 0) * dt * 2.6;
      if (rat.state === 'hidden') return inp; // A/D or ←/→ pick a tunnel exit
      const fwd = -inp.my;
      const mx = Math.cos(v.yaw) * fwd + Math.cos(v.yaw + Math.PI / 2) * inp.mx;
      const my = Math.sin(v.yaw) * fwd + Math.sin(v.yaw + Math.PI / 2) * inp.mx;
      return { ...inp, mx, my };
    };
    const withMouse = (inp) => {
      if (!inp) return inp;
      const out = {
        ...inp,
        act: inp.act || mouseBtn.actHeld, actP: inp.actP || mouseBtn.actP,
        dig: inp.dig || mouseBtn.digHeld, digP: inp.digP || mouseBtn.digP,
      };
      mouseBtn.actP = false;
      mouseBtn.digP = false;
      return out;
    };

    const drawViews = () => (viewModeRef.current === 'top' ? [{ mode: 'top' }] : views.map((v) => ({ mode: 'rat', ratId: v.ratId ?? 0, yaw: v.yaw, pitch: v.pitch })));
    if (import.meta.env.DEV) window.__draw = () => { r3d.render(game, drawViews()); render2d(mini, game); };

    // ---- online wiring ----
    const sync = isGuest ? createGuestSync(game) : null;
    const remote = isOnline && !isGuest ? createRemoteInputs() : null;
    const sendInput = isGuest ? createInputSender(send, 30) : null;
    let snapT = 0;
    let prevNames = new Map((roster || []).map((p) => [p.slot, p.name]));
    const unsubNet = isOnline ? subscribe((m, sess) => {
      if (m.t === 'in' && remote) remote.receive(m.s, m.d);
      else if (m.t === 'snap' && sync) {
        sync.apply(m.d);
        for (const ev of m.ev || []) onEvent(ev);
      } else if (m.t === 'lobby') {
        const now = new Map(sess.players.map((p) => [p.slot, p.name]));
        for (const [slot, name] of now) if (!prevNames.has(slot)) pushToast(`🐀 ${name} joined the squad`, 3);
        for (const [slot, name] of prevNames) if (!now.has(slot)) pushToast(`👋 ${name} left the squad`, 3);
        prevNames = now;
        if (remote) { // seat changes: a joiner takes a free rat, a leaver's rat carries on under computer control
          for (let i = 1; i < game.squad; i++) {
            const slot = `n${i}`;
            const p = sess.players.find((x) => x.slot === slot);
            const want = p ? slot : 'ai';
            if (game.rats[i].controller !== want) { game.setSeat(i, want, p?.name); if (!p) remote.drop(slot); }
          }
        }
      } else if (m.t === 'closed') setNetMsg(sess.err || 'The host left the room.');
      else if (m.t === 'disconnected') setNetMsg('Connection to the server was lost.');
    }) : null;

    let last = performance.now();
    let hudT = 0;
    let miniT = 0;
    let raf;
    const loop = (now) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const inp = input.read();
      const anyKey = !isOnline && inp.p1 && (inp.p1.actP || inp.p1.digP || inp.p1.mx || inp.p1.my || inp.p1.turn);

      if (introRef.current > 0) {
        // opening title card: slow cinematic pan, any key skips
        introRef.current -= dt;
        if (!isOnline && narrDoneRef.current && introRef.current > 1) introRef.current = 1; // story told: move on
        views.forEach((v) => (v.yaw += dt * 0.25));
        if (introRef.current <= 0 || anyKey || (!isOnline && inp.pauseP)) { endIntro(); views.forEach((v) => (v.yaw = 0)); }
      } else {
        if (inp.helpP) setHelpOpen(!helpRef.current);
        else if (inp.pauseP && !game.over) {
          if (helpRef.current) setHelpOpen(false);
          else setPause(!pausedRef.current);
        }
        if (inp.viewP) toggleView();
        if (inp.fullP) toggleFullscreen();
      }

      const ratFor = (slot) => game.rats.find((r) => r.controller === slot);
      for (const v of views) {
        const r = ratFor(v.slot);
        if (r && v.ratId !== r.id) {
          // switched rat (Tab) — snap the camera behind the new one
          v.ratId = r.id;
          v.yaw = r.dir;
          v.pitch = 0.05;
        }
        if (r && r.state === 'tunnel') {
          const h = game.holes.find((x) => x.id === r.exitHole);
          if (h) v.yaw = Math.atan2(h.fy - h.ty, h.fx - h.tx) || v.yaw;
        }
      }
      if (isOnline) {
        // the night never waits for anyone: a menu only stops *your* rat
        const live = introRef.current <= 0;
        const menuOpen = pausedRef.current || helpRef.current;
        const mine = live && !menuOpen ? toRatControls(withMouse(inp.p1), views[0], ratFor(mySlot), dt) : null;
        if (isGuest) {
          sendInput(mine, now);
          sync.smooth(dt);
        } else {
          const frame = { p1: mine || {} };
          frame.cmd = inp.cmd; // the host's orders to computer-controlled teammates
          for (const r of game.rats) if (r.controller !== 'ai' && r.controller !== 'p1') frame[r.controller] = remote.consume(r.controller);
          if (live) game.update(dt, frame);
          snapT -= dt;
          if (snapT <= 0) {
            snapT = 1 / 15;
            sendRaw(`{"t":"snap","d":${snapshotGame(game)},"ev":${JSON.stringify(evBuf.splice(0))}}`);
          }
        }
      } else if (!pausedRef.current && !helpRef.current && introRef.current <= 0) {
        inp.p1 = toRatControls(withMouse(inp.p1), views[0], ratFor('p1'), dt);
        game.update(dt, inp);
      }
      r3d.render(game, drawViews());
      miniT -= dt;
      if (miniT <= 0) {
        miniT = 1 / 15;
        render2d(mini, game);
      }
      hudT -= dt;
      if (hudT <= 0) {
        hudT = 0.1;
        const h = game.hud();
        h.views = views.map((v) => {
          const r = ratFor(v.slot);
          return {
            slot: v.slot,
            hint: hintFor(game, r, v.slot),
            compass: viewModeRef.current === 'rat' ? compassTo(game, r, v.yaw) : null,
            seen: awarenessOf(game, r),
            stamina: r ? r.stamina : 1,
            sprinting: r ? r.sprinting : false,
          };
        });
        setHud(h);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    // Elder Whiskers tells the night's story while the title card pans over the kitchen
    const st = STORY[levelNum];
    const tellStory = () => {
      if (!alive) return;
      if (st) narrate(st.story, { clip: `story-${levelNum}`, onend: () => { narrDoneRef.current = true; } });
      else narrDoneRef.current = true;
    };
    const startTalk = setTimeout(tellStory, 500);
    return () => {
      alive = false;
      unsubNet?.();
      clearTimeout(startTalk);
      stopVoice();
      cancelAnimationFrame(raf);
      input.dispose();
      r3d.dispose();
      cv.removeEventListener('pointerdown', down);
      cv.removeEventListener('wheel', wheel);
      cv.removeEventListener('contextmenu', noMenu);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      document.removeEventListener('pointerlockchange', lockChange);
      if (document.pointerLockElement) document.exitPointerLock();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // one sound button: everything -> effects only (voice off) -> silent -> everything
  const audioMode = muted ? 'off' : voiceSupported && !voiceOn ? 'fx' : 'all';
  const cycleAudio = () => {
    if (audioMode === 'all' && voiceSupported) { setVoiceOn(false); setVoice(false); }
    else if (audioMode !== 'off') { setMuted(true); setMute(true); setVoiceOn(false); setVoice(false); }
    else { setMuted(false); setMute(false); if (voiceSupported) { setVoiceOn(true); setVoice(true); } }
  };
  const [tipOn, setTipOn] = useState(true);
  useEffect(() => { setTipOn(true); const t = setTimeout(() => setTipOn(false), 9000); return () => clearTimeout(t); }, [levelNum]);
  useEffect(() => { if (locked) try { localStorage.setItem('rik-tip-seen', '1'); } catch { /* ignore */ } }, [locked]);
  const toggleVoice = () => { setVoiceOn(!voiceOn); setVoice(!voiceOn); };
  const order = (cmd) => gameRef.current?.setCommand(cmd);
  const hasNext = levelNum < LEVELS.length;
  const noFocus = (e) => e.preventDefault();

  return (
    <div className={`game-full ${hud?.awake ? 'lights-on' : 'lights-off'}`}>
      <canvas ref={canvasRef} className={`view3d ${locked ? 'locked' : ''}`} />
      <div className="vignette" />
      <div className="letterbox top" />
      <div className="letterbox bottom" />
      {flash > 0 && <div key={flash} className="hit-flash" />}
      {isOnline && session.code && <div className="net-tag"><Icon n="globe" /> {session.code}</div>}
      {netMsg && (
        <div className="overlay">
          <div className="card center">
            <h2><Icon n="globe" /> {netMsg}</h2>
            <button className="btn primary" onClick={onQuit}>Back to menu</button>
          </div>
        </div>
      )}
      {hud && !intro && (() => {
        const lvl = Math.max(0, ...hud.views.map((v) => (v.seen ? v.seen.level : 0)));
        return lvl > 0.02 ? <div className="seen-glow" style={{ opacity: Math.min(1, lvl * 0.9) }} /> : null;
      })()}
      {hud && !intro && hud.aimedAt != null && hud.rats.some((r) => r.id === hud.aimedAt && (hud.mode === 'online' ? r.controller === hud.localSlot : r.controller !== 'ai')) && (
        <div className="aimed-warning"><span><Icon n="pistol" /> AIMED AT — sidestep!</span></div>
      )}
      <canvas ref={miniRef} className={`minimap ${viewMode === 'top' || intro ? 'hidden' : ''}`} width={WIDTH} height={HEIGHT} />

      {hud && !intro && (
        <>
          <TopLeft hud={hud} />
          <TopCenter hud={hud} />
          <div className="hud-buttons">
            <button onMouseDown={noFocus} onClick={toggleView} title="Switch view (V)">{viewMode === 'rat' ? <Icon n="map" /> : <Icon n="rat" />}</button>
            <button onMouseDown={noFocus} onClick={cycleAudio} title={audioMode === 'all' ? 'Sound: effects + voice (click: voice off)' : audioMode === 'fx' ? 'Sound: effects only (click: mute)' : 'Sound off (click: on)'}><Icon n={audioMode === 'all' ? 'sound-on' : audioMode === 'fx' ? 'sound-mid' : 'sound-off'} /></button>
            <button onMouseDown={noFocus} onClick={() => setPause(true)} title="Pause · controls · fullscreen (Esc)"><Icon n="pause" /></button>
          </div>
          <Team hud={hud} onOrder={order} />
          {hud.tunnels.under && <TunnelMap t={hud.tunnels} />}
          <div className={`prompts n${hud.views.length}`}>
            {hud.views.map((v) => <Prompt key={v.slot} v={v} time={hud.time} />)}
          </div>
          {viewMode === 'rat' && !locked && tipOn && !(typeof localStorage !== 'undefined' && localStorage.getItem('rik-tip-seen')) && (
            <div className="mouse-tip"><Icon n="mouse" /> Click the game to look around with your mouse or touchpad · WASD to walk</div>
          )}
        </>
      )}

      <div className="toasts">
        {!intro && toasts.map((t) => <div key={t.id} className="toast"><Rich>{t.text}</Rich></div>)}
      </div>

      {intro && (
        <div className="night-card" onClick={endIntro}>
          <div className="nc-night">Night {level.n}</div>
          <div className="nc-name">{level.name}</div>
          {STORY[levelNum] && (
            <div className="nc-story"><span className="nc-who"><Icon n="rat" /> {NARRATOR}</span>“{STORY[levelNum].story}”</div>
          )}
          <div className="nc-intro"><Icon n="bulb" /> {level.intro}</div>
          <div className="nc-goal">
            <Icon n="target" /> Steal <b>{Math.round((level.target * MODES[mode].targetMul) / 5) * 5}</b> points of food and bring it to a hole before dawn
          </div>
          <div className="nc-skip">Press any key</div>
          <div className="nc-credit">A game by Perlevel</div>
        </div>
      )}

      {help && <HelpOverlay mode={mode} onClose={() => setHelpOpen(false)} />}

      {paused && !result && !help && (
        <div className="overlay">
          <div className="card center pause-card">
            <h2>{isOnline ? 'Menu' : 'Paused'}</h2>
            {isOnline && <p className="muted">The night keeps running for your squad — your rat stands still while this is open.</p>}
            <button className="btn primary" onClick={() => { setPause(false); try { canvasRef.current.requestPointerLock?.(); } catch { /* ignore */ } }}>Resume</button>
            <div className="settings">
              <label>
                <span><Icon n="mouse" /> Look sensitivity</span>
                <input type="range" min="0.3" max="2.5" step="0.1" value={settings.sens} onChange={(e) => setSettings({ sens: Number(e.target.value) })} />
                <b>{settings.sens.toFixed(1)}×</b>
              </label>
              <label className="check">
                <input type="checkbox" checked={settings.invertY} onChange={(e) => setSettings({ invertY: e.target.checked })} />
                <span>Invert up/down look</span>
              </label>
            </div>
            <button className="btn" onClick={() => setHelpOpen(true)}>Controls</button>
            <button className="btn" onClick={toggleFullscreen}>Fullscreen</button>
            <button className="btn" onClick={onRetry}>Restart night</button>
            <button className="btn" onClick={onQuit}>Quit to levels</button>
          </div>
        </div>
      )}
      {result && (
        <div className="overlay">
          <div className="card center result">
            <div className="result-icon">{result.won ? <><Icon n="cheese" /><Icon n="rat" /><Icon n="cheese" /></> : <Icon n="trap" />}</div>
            <h2>{result.won ? 'Night cleared!' : 'Busted!'}</h2>
            <p className="muted">{result.reason}</p>
            {result.won && STORY[levelNum] && (
              <p className="outro"><span className="nc-who"><Icon n="rat" /> {NARRATOR}</span>{STORY[levelNum].win}</p>
            )}
            {result.won && STORY[levelNum] && STORY[levelNum].ending && (
              <div className="epilogue">{STORY[levelNum].ending.map((t, i) => <p key={i}>{t}</p>)}</div>
            )}
            <div className="big-stars">{[1, 2, 3].map((s) => <Icon key={s} n={result.stars >= s ? 'star' : 'star-o'} />)}</div>
            <div className="result-stats">
              <div><b>{result.score}</b><span>score</span></div>
              <div><b>{result.target}</b><span>target</span></div>
              <div><b>{result.stolen}</b><span>food stolen</span></div>
              <div><b>{result.caught}</b><span>rats caught</span></div>
            </div>
            <div className="row center">
              {isGuest ? <p className="muted">Waiting for the host to pick the next night…</p> : (
                <>
                  {result.won && hasNext && <button className="btn primary" onClick={onNext}>Next night ▶</button>}
                  <button className={`btn ${result.won && hasNext ? '' : 'primary'}`} onClick={onRetry}>Retry</button>
                </>
              )}
              <button className="btn" onClick={onQuit}>{isOnline ? 'Leave room' : 'Levels'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function TopLeft({ hud }) {
  const pct = Math.min(100, (hud.score / hud.target) * 100);
  return (
    <div className="hud-tl">
      <div className="tl-score" title={`Night ${hud.level.n} · ${hud.level.name}`}>
        <span className="tl-icon"><Icon n="cheese" /></span>
        <div className="bar"><div className={`fill ${pct >= 100 ? 'done' : ''}`} style={{ width: `${pct}%` }} /></div>
        <b>{hud.score}</b><small>/ {hud.target}</small>
      </div>
      <div className="tl-row">
        <span title={`Night ${hud.level.n} · ${hud.level.name} — time until dawn`}><Icon n="moon" />{hud.level.n} <Icon n="timer" /> {fmt(hud.timeLeft)}</span>
        <span title="Lives">{Array.from({ length: Math.max(0, hud.lives) }, (_, i) => <Icon key={i} n="heart" />)}</span>
        <span className="dig-count" title={`New tunnels you can still dig tonight: ${hud.digsLeft} of ${hud.digsMax}`}>
          <Icon n="pickaxe" />
          <span className="dig-pips">
            {Array.from({ length: hud.digsMax }, (_, i) => <i key={i} className={i < hud.digsLeft ? '' : 'used'} />)}
          </span>
        </span>
      </div>
    </div>
  );
}

function TopCenter({ hud }) {
  return (
    <div className="hud-tc">
      <div className={`phase ${hud.awake ? 'awake' : 'asleep'}`}>
        {hud.awake ? <><Icon n="bulb" /> HUMAN AWAKE · {Math.ceil(hud.phaseLeft)}s</> : <><Icon n="moon" /> Human asleep · wakes in {Math.ceil(hud.phaseLeft)}s</>}
      </div>
      <div className="timeline" title="Tonight — yellow = human awake">
        {hud.windows.map(([a, b], i) => (
          <div key={i} className="tl-awake" style={{ left: `${(a / hud.duration) * 100}%`, width: `${((b - a) / hud.duration) * 100}%` }} />
        ))}
        <div className="tl-now" style={{ left: `${(hud.time / hud.duration) * 100}%` }} />
      </div>
      {!hud.awake && hud.suspicion > 1 && (
        <div className="sus" title="Noise wakes the human">
          <Icon n="angry" /> <div className="bar small"><div className="fill sus" style={{ width: `${hud.suspicion}%` }} /></div>
        </div>
      )}
    </div>
  );
}

function Prompt({ v, time }) {
  const h = v.hint && !(v.hint.idle && time > 12) ? v.hint : null; // the generic tip only shows at the start of a night
  return (
    <div className="prompt-col">
      {v.seen && (
        <div className={`seen ${v.seen.chase ? 'chase' : ''}`}>
          {v.seen.chase ? (
            <>
              <span><Icon n="scared" /> {v.seen.by === 'cat' ? 'The cat' : 'The human'} SPOTTED you — RUN!</span>
              {v.hint?.tone === 'bad' && v.hint.keys?.map(([k, what]) => (
                <span key={k + what} className="p-key"><kbd>{k}</kbd>{what}</span>
              ))}
            </>
          ) : (
            <>
              <span><Icon n="eye" /> {v.seen.by === 'cat' ? 'The cat' : 'The human'} is noticing you…</span>
              <div className="seen-bar"><div style={{ width: `${v.seen.level * 100}%` }} /></div>
            </>
          )}
        </div>
      )}
      {!v.seen && h && (
        <div className={`prompt ${h.tone || ''} ${h.goal ? 'goal' : ''}`}>
          <span className="p-icon"><Rich>{h.icon}</Rich></span>
          <span className="p-text"><Rich>{h.text}</Rich></span>
          {v.compass && h.goal && (
            <span className="p-compass" title="Nearest tunnel">
              <span className="needle" style={{ transform: `rotate(${v.compass.angle}rad)` }}>▲</span>{v.compass.dist}m
            </span>
          )}
          {h.keys?.map(([k, what]) => (
            <span key={k + what} className="p-key"><kbd>{k}</kbd>{what}</span>
          ))}
        </div>
      )}
      {v.stamina < 0.98 && (
        <div className={`stamina ${v.stamina < 0.2 ? 'low' : ''}`} title="Sprint stamina">
          <div style={{ width: `${v.stamina * 100}%` }} />
        </div>
      )}
    </div>
  );
}

function Team({ hud, onOrder }) {
  const status = (r) => {
    if (r.state === 'dead') return `💀 ${Math.max(0, r.respawn).toFixed(0)}s`;
    if (r.state === 'hidden' || r.state === 'tunnel') return '🕳️';
    if (r.stuck) return '🍯';
    if (r.helping) return '🤝';
    if (r.carrying) return FOOD[r.carrying].emoji;
    return '';
  };
  if (hud.rats.length === 1 && hud.mode === 'solo') return null;
  return (
    <div className="hud-bl">
      {hud.rats.map((r) => (
        <div key={r.id} className={`ratchip ${r.controller === hud.localSlot ? 'p1' : r.controller === 'ai' ? 'ai' : 'p2'}`}>
          <span className="dot" style={{ background: r.color }} />
          {r.name}
          <small>{r.controller === hud.localSlot ? 'YOU' : ''}</small>
          <span><Rich>{status(r)}</Rich></span>
        </div>
      ))}
      {hud.mode === 'online' && hud.localSlot === 'p1' && hud.rats.some((r) => r.controller === 'ai') && (
        <div className="orders">
          {[['steal', '1', '🧀 Steal'], ['follow', '2', '🐾 Follow'], ['hide', '3', '🕳️ Hide'], ['distract', '4', '🔔 Distract']].map(([k, n, l]) => (
            <button key={k} className={hud.command === k ? 'on' : ''} onMouseDown={(e) => e.preventDefault()} onClick={() => onOrder(k)}>
              <kbd>{n}</kbd> <Rich>{l}</Rich>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
