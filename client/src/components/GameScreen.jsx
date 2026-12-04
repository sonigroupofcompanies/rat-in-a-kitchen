import React, { useEffect, useRef, useState } from 'react';
import { Game } from '../game/engine';
import { drawMinimap as render2d } from '../game/minimap';
import { createRenderer3D } from '../game/render3d';
import { createInput } from '../game/input';
import { play, isMuted, setMuted } from '../game/audio';
import { WIDTH, HEIGHT, MODES } from '../game/constants';
import { LEVELS } from '../game/levels';
import { FOOD } from '../game/food';
import { hintFor, compassTo, awarenessOf } from '../game/hints';
import HelpOverlay from './HelpOverlay';

function loadSettings() {
  try { return { sens: 1, invertY: false, ...JSON.parse(localStorage.getItem('rik-controls') || '{}') }; } catch { return { sens: 1, invertY: false }; }
}

const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const INTRO_SECS = 5;

export function toggleFullscreen() {
  try {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen?.({ navigationUI: 'hide' });
  } catch { /* not allowed here */ }
}

export default function GameScreen({ levelNum, mode, onFinish, onRetry, onNext, onQuit }) {
  const canvasRef = useRef(null);
  const miniRef = useRef(null);
  const gameRef = useRef(null);
  const pausedRef = useRef(false);
  const helpRef = useRef(false);
  const introRef = useRef(INTRO_SECS);
  const viewModeRef = useRef('rat');
  const [hud, setHud] = useState(null);
  const [toasts, setToasts] = useState([]);
  const [paused, setPaused] = useState(false);
  const [help, setHelp] = useState(false);
  const [intro, setIntro] = useState(true);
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

  const setPause = (v) => { pausedRef.current = v; setPaused(v); };
  const setHelpOpen = (v) => { helpRef.current = v; setHelp(v); };
  const endIntro = () => { introRef.current = 0; setIntro(false); };
  const toggleView = () => { viewModeRef.current = viewModeRef.current === 'rat' ? 'top' : 'rat'; setViewMode(viewModeRef.current); };

  useEffect(() => {
    const mini = miniRef.current.getContext('2d');
    const cv = canvasRef.current;
    const r3d = createRenderer3D(cv);
    const onEvent = (ev) => {
      if (ev.type === 'sfx') {
        play(ev.name);
        if (ev.name === 'caught' || ev.name === 'snap') setFlash((f) => f + 1);
      } else if (ev.type === 'toast') {
        const id = Math.random();
        setToasts((t) => [...t.slice(-2), { id, text: ev.text }]);
        setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), (ev.secs || 3) * 1000);
      } else if (ev.type === 'over') {
        setResult(ev.result);
        if (document.pointerLockElement) document.exitPointerLock();
        onFinish(ev.result);
      }
    };
    const game = new Game({ levelNum, mode, onEvent });
    gameRef.current = game;
    const input = createInput(mode);
    // one camera per human player; yaw/pitch = where the camera looks, W walks that way
    const views = [{ slot: 'p1', yaw: 0, pitch: 0.05 }, ...(mode === 'coop' ? [{ slot: 'p2', yaw: 0, pitch: 0.05 }] : [])];
    if (import.meta.env.DEV) { window.__game = game; window.__views = views; }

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
    // Player 2 in co-op has no mouse: ↑/↓ walk, ←/→ turn.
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

    let last = performance.now();
    let hudT = 0;
    let miniT = 0;
    let raf;
    const loop = (now) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const inp = input.read();
      const anyKey = inp.p1 && (inp.p1.actP || inp.p1.digP || inp.p1.mx || inp.p1.my || inp.p1.turn);

      if (introRef.current > 0) {
        // opening title card: slow cinematic pan, any key skips
        introRef.current -= dt;
        views.forEach((v) => (v.yaw += dt * 0.25));
        if (introRef.current <= 0 || anyKey || inp.pauseP) { endIntro(); views.forEach((v) => (v.yaw = 0)); }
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
      if (!pausedRef.current && !helpRef.current && introRef.current <= 0) {
        inp.p1 = toRatControls(withMouse(inp.p1), views[0], ratFor('p1'), dt);
        if (views[1]) inp.p2 = toRatControls(inp.p2, views[1], ratFor('p2'), dt);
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
            hint: hintFor(game, r, v.slot, mode === 'coop'),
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
    return () => {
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

  const toggleMute = () => { setMuted(!muted); setMute(!muted); };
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
      {hud && !intro && (() => {
        const lvl = Math.max(0, ...hud.views.map((v) => (v.seen ? v.seen.level : 0)));
        return lvl > 0.02 ? <div className="seen-glow" style={{ opacity: Math.min(1, lvl * 0.9) }} /> : null;
      })()}
      {mode === 'coop' && viewMode === 'rat' && <div className="split" />}
      <canvas ref={miniRef} className={`minimap ${viewMode === 'top' || intro ? 'hidden' : ''}`} width={WIDTH} height={HEIGHT} />

      {hud && !intro && (
        <>
          <TopLeft hud={hud} />
          <TopCenter hud={hud} />
          <div className="hud-buttons">
            <button onMouseDown={noFocus} onClick={toggleView} title="Switch view (V)">{viewMode === 'rat' ? '🗺️' : '🐀'}</button>
            <button onMouseDown={noFocus} onClick={() => setHelpOpen(true)} title="Controls (H)">❔</button>
            <button onMouseDown={noFocus} onClick={toggleMute} title="Sound">{muted ? '🔇' : '🔊'}</button>
            <button onMouseDown={noFocus} onClick={toggleFullscreen} title="Fullscreen (F)">⛶</button>
            <button onMouseDown={noFocus} onClick={() => setPause(true)} title="Pause (Esc)">⏸</button>
          </div>
          <Team hud={hud} onOrder={order} />
          <div className={`prompts n${hud.views.length}`}>
            {hud.views.map((v) => <Prompt key={v.slot} v={v} coop={mode === 'coop'} />)}
          </div>
          {viewMode === 'rat' && !locked && (
            <div className="mouse-tip">🖱️ Click the game to look around with your mouse or touchpad · WASD to walk</div>
          )}
        </>
      )}

      <div className="toasts">
        {!intro && toasts.map((t) => <div key={t.id} className="toast">{t.text}</div>)}
      </div>

      {intro && (
        <div className="night-card" onClick={endIntro}>
          <div className="nc-night">Night {level.n}</div>
          <div className="nc-name">{level.name}</div>
          <div className="nc-intro">{level.intro}</div>
          <div className="nc-goal">
            🎯 Steal <b>{Math.round((level.target * MODES[mode].targetMul) / 5) * 5}</b> points of food and bring it to a hole before dawn
          </div>
          <div className="nc-skip">Press any key</div>
        </div>
      )}

      {help && <HelpOverlay mode={mode} onClose={() => setHelpOpen(false)} />}

      {paused && !result && !help && (
        <div className="overlay">
          <div className="card center pause-card">
            <h2>Paused</h2>
            <button className="btn primary" onClick={() => { setPause(false); try { canvasRef.current.requestPointerLock?.(); } catch { /* ignore */ } }}>Resume</button>
            <div className="settings">
              <label>
                <span>🖱️ Look sensitivity</span>
                <input type="range" min="0.3" max="2.5" step="0.1" value={settings.sens} onChange={(e) => setSettings({ sens: Number(e.target.value) })} />
                <b>{settings.sens.toFixed(1)}×</b>
              </label>
              <label className="check">
                <input type="checkbox" checked={settings.invertY} onChange={(e) => setSettings({ invertY: e.target.checked })} />
                <span>Invert up/down look</span>
              </label>
            </div>
            <button className="btn" onClick={() => setHelpOpen(true)}>Controls</button>
            <button className="btn" onClick={onRetry}>Restart night</button>
            <button className="btn" onClick={onQuit}>Quit to levels</button>
          </div>
        </div>
      )}
      {result && (
        <div className="overlay">
          <div className="card center result">
            <div className="result-icon">{result.won ? '🧀🐀🧀' : '🪤'}</div>
            <h2>{result.won ? 'Night cleared!' : 'Busted!'}</h2>
            <p className="muted">{result.reason}</p>
            <div className="big-stars">{[1, 2, 3].map((s) => (result.stars >= s ? '★' : '☆')).join(' ')}</div>
            <div className="result-stats">
              <div><b>{result.score}</b><span>score</span></div>
              <div><b>{result.target}</b><span>target</span></div>
              <div><b>{result.stolen}</b><span>food stolen</span></div>
              <div><b>{result.caught}</b><span>rats caught</span></div>
            </div>
            <div className="row center">
              {result.won && hasNext && <button className="btn primary" onClick={onNext}>Next night ▶</button>}
              <button className={`btn ${result.won && hasNext ? '' : 'primary'}`} onClick={onRetry}>Retry</button>
              <button className="btn" onClick={onQuit}>Levels</button>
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
      <div className="tl-night">Night {hud.level.n} · <span>{hud.level.name}</span></div>
      <div className="tl-score">
        <span className="tl-icon">🧀</span>
        <div className="bar"><div className={`fill ${pct >= 100 ? 'done' : ''}`} style={{ width: `${pct}%` }} /></div>
        <b>{hud.score}</b><small>/ {hud.target}</small>
      </div>
      <div className="tl-row">
        <span title="Time until dawn">⏱ {fmt(hud.timeLeft)}</span>
        <span title="Lives">{'❤️'.repeat(Math.max(0, hud.lives))}</span>
        <span title="Tunnels you can still dig">⛏ {hud.digsLeft}</span>
      </div>
    </div>
  );
}

function TopCenter({ hud }) {
  return (
    <div className="hud-tc">
      <div className={`phase ${hud.awake ? 'awake' : 'asleep'}`}>
        {hud.awake ? `💡 HUMAN AWAKE · ${Math.ceil(hud.phaseLeft)}s` : `🌙 Human asleep · wakes in ${Math.ceil(hud.phaseLeft)}s`}
      </div>
      <div className="timeline" title="Tonight — yellow = human awake">
        {hud.windows.map(([a, b], i) => (
          <div key={i} className="tl-awake" style={{ left: `${(a / hud.duration) * 100}%`, width: `${((b - a) / hud.duration) * 100}%` }} />
        ))}
        <div className="tl-now" style={{ left: `${(hud.time / hud.duration) * 100}%` }} />
      </div>
      {!hud.awake && hud.suspicion > 1 && (
        <div className="sus" title="Noise wakes the human">
          😠 <div className="bar small"><div className="fill sus" style={{ width: `${hud.suspicion}%` }} /></div>
        </div>
      )}
    </div>
  );
}

function Prompt({ v, coop }) {
  const h = v.hint;
  return (
    <div className="prompt-col">
      {v.seen && (
        <div className={`seen ${v.seen.chase ? 'chase' : ''}`}>
          {v.seen.chase ? (
            <span>😱 {v.seen.by === 'cat' ? 'The cat' : 'The human'} SPOTTED you — RUN!</span>
          ) : (
            <>
              <span>👁 {v.seen.by === 'cat' ? 'The cat' : 'The human'} is noticing you…</span>
              <div className="seen-bar"><div style={{ width: `${v.seen.level * 100}%` }} /></div>
            </>
          )}
        </div>
      )}
      {v.compass && (
        <div className="compass" title="Nearest hole">
          <div className="needle" style={{ transform: `rotate(${v.compass.angle}rad)` }}>▲</div>
          <span>🕳️ {v.compass.dist}m</span>
        </div>
      )}
      {h && (
        <div className={`prompt ${h.tone || ''} ${h.goal ? 'goal' : ''}`}>
          <span className="p-icon">{h.icon}</span>
          <span className="p-text">{h.text}</span>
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
      {coop && <div className="slot-tag">{v.slot.toUpperCase()}</div>}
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
        <div key={r.id} className={`ratchip ${r.controller}`}>
          <span className="dot" style={{ background: r.color }} />
          {r.name}
          <small>{r.controller === 'p1' ? 'YOU' : r.controller === 'p2' ? 'P2' : 'AI'}</small>
          <span>{status(r)}</span>
        </div>
      ))}
      {hud.mode === 'squad' && (
        <div className="orders">
          {[['steal', '1', '🧀 Steal'], ['follow', '2', '🐾 Follow'], ['hide', '3', '🕳️ Hide']].map(([k, n, l]) => (
            <button key={k} className={hud.command === k ? 'on' : ''} onMouseDown={(e) => e.preventDefault()} onClick={() => onOrder(k)}>
              <kbd>{n}</kbd> {l}
            </button>
          ))}
          <span className="orders-tip"><kbd>Tab</kbd> switch rat</span>
        </div>
      )}
    </div>
  );
}
