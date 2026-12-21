// One shared WebSocket to the room server, plus the room state every screen reads.
const listeners = new Set();
let ws = null;

export const session = {
  connected: false, code: null, slot: null, host: false, size: 3, level: 1, status: 'idle', players: [], name: '', err: null,
};

const resetRoom = () => Object.assign(session, { code: null, slot: null, host: false, status: 'idle', players: [], err: null });

export function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }
const emit = (m) => { for (const l of [...listeners]) l(m, session); };

function onMessage(m) {
  switch (m.t) {
    case 'you': session.slot = m.slot; session.host = !!m.host; session.err = null; break;
    case 'lobby': Object.assign(session, { code: m.code, size: m.size, level: m.level, status: m.status, players: m.players, err: null }); break;
    case 'start': Object.assign(session, { status: 'playing', level: m.level, size: m.size, players: m.players }); break;
    case 'closed': resetRoom(); session.err = m.reason || 'The room was closed.'; break;
    case 'err': session.err = m.msg; break;
    default:
  }
  emit(m);
}

export function connect() {
  if (ws && ws.readyState === 1) return Promise.resolve();
  if (ws && ws.readyState === 0) return new Promise((res, rej) => { ws.addEventListener('open', () => res(), { once: true }); ws.addEventListener('error', () => rej(new Error('connect')), { once: true }); });
  return new Promise((resolve, reject) => {
    const url = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;
    let sock;
    try { sock = new WebSocket(url); } catch (e) { reject(e); return; }
    ws = sock;
    const t = setTimeout(() => { try { sock.close(); } catch { /* ignore */ } reject(new Error('timeout')); }, 6000);
    sock.onopen = () => { clearTimeout(t); session.connected = true; resolve(); };
    sock.onmessage = (e) => { try { onMessage(JSON.parse(e.data)); } catch { /* ignore */ } };
    sock.onclose = () => {
      clearTimeout(t);
      const wasInRoom = !!session.code;
      session.connected = false;
      if (ws === sock) ws = null;
      resetRoom();
      if (wasInRoom) session.err = 'Connection to the server was lost.';
      emit({ t: 'disconnected' });
      reject(new Error('closed'));
    };
    sock.onerror = () => { /* onclose follows */ };
  });
}

export const sendRaw = (text) => { if (ws && ws.readyState === 1) ws.send(text); };
export const send = (o) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };
export function leave() { send({ t: 'leave' }); resetRoom(); }
export function disconnect() { try { ws?.close(); } catch { /* ignore */ } }
