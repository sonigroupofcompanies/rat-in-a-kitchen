// Online rooms: a tiny WebSocket server (RFC 6455, no dependencies) plus room / seat management.
//
// Model: the HOST's browser runs the game. The server only
//   - makes room codes (RAT + 3 digits) and tracks who sits where,
//   - relays guest inputs to the host ({t:'in'}), and host snapshots to the guests ({t:'snap'}).
// Seats: slot 'p1' = host (rat 0), 'n1'..'n3' = guests (rat 1..3). Empty seats are played by AI rats on the host.
import crypto from 'node:crypto';

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const MAX_FRAME = 256 * 1024; // largest accepted message
const MAX_CLIENTS = 300;
const MAX_ROOMS = 150;
const MAX_LEVEL = 12;
const CODE_PREFIX = 'RAT';

const rooms = new Map(); // code -> room
const clients = new Set();
const joinFails = new Map(); // ip -> { n, until }
let nextClientId = 1;

// ---------------------------------------------------------------- WebSocket framing
function frame(opcode, payload) {
  const body = Buffer.isBuffer(payload) ? payload : Buffer.from(payload);
  const n = body.length;
  let head;
  if (n < 126) head = Buffer.from([0x80 | opcode, n]);
  else if (n < 65536) { head = Buffer.alloc(4); head[0] = 0x80 | opcode; head[1] = 126; head.writeUInt16BE(n, 2); }
  else { head = Buffer.alloc(10); head[0] = 0x80 | opcode; head[1] = 127; head.writeBigUInt64BE(BigInt(n), 2); }
  return Buffer.concat([head, body]);
}

class Client {
  constructor(socket, ip) {
    this.id = nextClientId++;
    this.socket = socket;
    this.ip = ip;
    this.buf = Buffer.alloc(0);
    this.frags = [];
    this.fragLen = 0;
    this.fragOp = 0;
    this.room = null;
    this.slot = null;
    this.name = 'Rat';
    this.lastSeen = Date.now();
    this.tokens = 200;
    this.tokenAt = Date.now();
    this.closed = false;
  }

  send(obj) { this.sendRaw(typeof obj === 'string' ? obj : JSON.stringify(obj)); }

  sendRaw(text, droppable = false) {
    if (this.closed) return;
    if (droppable && this.socket.writableLength > 1024 * 1024) return; // slow reader: skip stale snapshots
    try { this.socket.write(frame(1, text)); } catch { this.close(); }
  }

  close(code = 1000) {
    if (this.closed) return;
    this.closed = true;
    try { this.socket.write(frame(8, Buffer.from([code >> 8, code & 255]))); } catch { /* gone */ }
    try { this.socket.end(); } catch { /* gone */ }
    onClose(this);
  }

  /** Feed raw bytes; calls onMessage(text) for each complete text message. */
  feed(chunk, onMessage) {
    this.buf = Buffer.concat([this.buf, chunk]);
    for (;;) {
      const b = this.buf;
      if (b.length < 2) return;
      const fin = (b[0] & 0x80) !== 0;
      const op = b[0] & 0x0f;
      const masked = (b[1] & 0x80) !== 0;
      let len = b[1] & 0x7f;
      let off = 2;
      if (len === 126) { if (b.length < 4) return; len = b.readUInt16BE(2); off = 4; }
      else if (len === 127) {
        if (b.length < 10) return;
        const big = b.readBigUInt64BE(2);
        if (big > BigInt(MAX_FRAME)) return this.close(1009);
        len = Number(big); off = 10;
      }
      if (!masked) return this.close(1002); // clients must mask
      if (len > MAX_FRAME) return this.close(1009);
      if (b.length < off + 4 + len) return;
      const mask = b.subarray(off, off + 4);
      const data = Buffer.from(b.subarray(off + 4, off + 4 + len));
      for (let i = 0; i < data.length; i++) data[i] ^= mask[i & 3];
      this.buf = b.subarray(off + 4 + len);
      this.lastSeen = Date.now();

      if (op === 8) return this.close();
      if (op === 9) { try { this.socket.write(frame(10, data)); } catch { /* gone */ } continue; }
      if (op === 10) continue;
      if (op === 1 || op === 2 || op === 0) {
        if (op !== 0) { this.frags = []; this.fragLen = 0; this.fragOp = op; }
        this.frags.push(data);
        this.fragLen += data.length;
        if (this.fragLen > MAX_FRAME) return this.close(1009);
        if (fin) {
          const whole = Buffer.concat(this.frags);
          this.frags = []; this.fragLen = 0;
          if (this.fragOp === 1) onMessage(whole.toString('utf8'));
        }
      } else return this.close(1002);
    }
  }
}

// ---------------------------------------------------------------- helpers
const cleanName = (s) => {
  const t = String(s ?? '').replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, 14);
  return t || `Rat${Math.floor(100 + Math.random() * 900)}`;
};
const slotIndex = (slot) => (slot === 'p1' ? 0 : Number(String(slot).slice(1)));
const slotName = (i) => (i === 0 ? 'p1' : `n${i}`);

function makeCode() {
  if (rooms.size >= 1000) return null; // every RAT### code is taken
  for (let tries = 0; tries < 200; tries++) {
    const code = CODE_PREFIX + String(Math.floor(Math.random() * 1000)).padStart(3, '0');
    if (!rooms.has(code)) return code;
  }
  for (let i = 0; i < 1000; i++) {
    const code = CODE_PREFIX + String(i).padStart(3, '0');
    if (!rooms.has(code)) return code;
  }
  return null;
}

const players = (room) => [...room.members.values()]
  .sort((a, b) => slotIndex(a.slot) - slotIndex(b.slot))
  .map((c) => ({ slot: c.slot, name: c.name, host: c === room.host }));

const lobbyMsg = (room) => ({ t: 'lobby', code: room.code, size: room.size, level: room.level, status: room.status, players: players(room) });
const broadcast = (room, obj) => { const s = JSON.stringify(obj); for (const c of room.members.values()) c.sendRaw(s); };
const freeSlot = (room) => { for (let i = 1; i < room.size; i++) if (![...room.members.values()].some((c) => c.slot === slotName(i))) return slotName(i); return null; };

function leaveRoom(c) {
  const room = c.room;
  if (!room) return;
  c.room = null;
  room.members.delete(c.id);
  if (room.host === c) {
    // the host runs the game: without them the room is over
    for (const m of room.members.values()) { m.room = null; m.slot = null; m.send({ t: 'closed', reason: 'The host left the room.' }); }
    rooms.delete(room.code);
  } else {
    c.slot = null;
    broadcast(room, lobbyMsg(room));
  }
}

function onClose(c) {
  clients.delete(c);
  leaveRoom(c);
}

// ---------------------------------------------------------------- message handling
function handle(c, text) {
  // rate limit: ~120 messages / second sustained
  const now = Date.now();
  c.tokens = Math.min(240, c.tokens + ((now - c.tokenAt) / 1000) * 120);
  c.tokenAt = now;
  if (--c.tokens < 0) return;

  let m;
  try { m = JSON.parse(text); } catch { return; }
  if (!m || typeof m.t !== 'string') return;
  const room = c.room;

  switch (m.t) {
    case 'create': {
      if (room) return c.send({ t: 'err', msg: 'You are already in a room.' });
      if (rooms.size >= MAX_ROOMS) return c.send({ t: 'err', msg: 'The server is full — try again in a bit.' });
      const code = makeCode();
      if (!code) return c.send({ t: 'err', msg: 'No room codes free right now.' });
      c.name = cleanName(m.name);
      const size = Math.max(2, Math.min(4, Number(m.size) | 0 || 3));
      const r = { code, host: c, members: new Map(), size, level: 1, status: 'lobby', created: now };
      c.room = r; c.slot = 'p1';
      r.members.set(c.id, c);
      rooms.set(code, r);
      c.send({ t: 'you', slot: c.slot, host: true });
      c.send(lobbyMsg(r));
      return;
    }
    case 'join': {
      if (room) return c.send({ t: 'err', msg: 'You are already in a room.' });
      const f = joinFails.get(c.ip);
      if (f && f.until > now) return c.send({ t: 'err', msg: 'Too many wrong codes — wait a minute.' });
      const code = String(m.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
      const r = rooms.get(code);
      const fail = (msg) => {
        const cur = joinFails.get(c.ip) || { n: 0, until: 0 };
        cur.n += 1;
        if (cur.n >= 8) { cur.until = now + 60_000; cur.n = 0; }
        joinFails.set(c.ip, cur);
        c.send({ t: 'err', msg });
      };
      if (!r) return fail('No room with that code.');
      const slot = freeSlot(r);
      if (!slot) return fail('That room is full.');
      c.name = cleanName(m.name);
      c.room = r; c.slot = slot;
      r.members.set(c.id, c);
      joinFails.delete(c.ip);
      c.send({ t: 'you', slot, host: false });
      broadcast(r, lobbyMsg(r));
      if (r.status === 'playing') c.send({ t: 'start', level: r.level, size: r.size, players: players(r), late: true });
      return;
    }
    case 'leave': return leaveRoom(c);
    case 'config': {
      if (!room || room.host !== c || room.status !== 'lobby') return;
      const level = Number(m.level) | 0;
      if (level >= 1 && level <= MAX_LEVEL) room.level = level;
      const size = Number(m.size) | 0;
      if (size >= 2 && size <= 4 && size >= room.members.size) room.size = size;
      broadcast(room, lobbyMsg(room));
      return;
    }
    case 'start': {
      if (!room || room.host !== c) return;
      const level = Number(m.level) | 0;
      if (level >= 1 && level <= MAX_LEVEL) room.level = level;
      room.status = 'playing';
      broadcast(room, { t: 'start', level: room.level, size: room.size, players: players(room) });
      return;
    }
    case 'in': // guest -> host: controls
      if (room && room.status === 'playing' && room.host !== c && room.host) {
        room.host.sendRaw(JSON.stringify({ t: 'in', s: c.slot, d: m.d }), true);
      }
      return;
    case 'snap': // host -> guests: game state
      if (room && room.host === c && room.status === 'playing') {
        for (const g of room.members.values()) if (g !== c) g.sendRaw(text, true);
      }
      return;
    case 'chat': {
      if (!room) return;
      const msg = String(m.msg || '').replace(/[\u0000-\u001f]/g, '').slice(0, 120);
      if (msg) broadcast(room, { t: 'chat', from: c.name, msg });
      return;
    }
    default:
  }
}

// ---------------------------------------------------------------- HTTP upgrade
function originAllowed(req) {
  const origin = req.headers.origin;
  if (!origin) return true; // non-browser clients
  try {
    const o = new URL(origin);
    if (o.host === req.headers.host) return true;
    if (o.hostname === 'localhost' || o.hostname === '127.0.0.1' || o.hostname === '[::1]') return true;
    const extra = (process.env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
    return extra.includes(origin);
  } catch { return false; }
}

export function attachRooms(httpServer) {
  httpServer.on('upgrade', (req, socket) => {
    const url = new URL(req.url, 'http://x');
    const key = req.headers['sec-websocket-key'];
    if (url.pathname !== '/ws' || !key || String(req.headers.upgrade).toLowerCase() !== 'websocket') { socket.destroy(); return; }
    if (!originAllowed(req) || clients.size >= MAX_CLIENTS) { socket.write('HTTP/1.1 403 Forbidden\r\n\r\n'); socket.destroy(); return; }
    const accept = crypto.createHash('sha1').update(key + GUID).digest('base64');
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
    socket.setNoDelay(true);
    const c = new Client(socket, req.socket.remoteAddress || '?');
    clients.add(c);
    socket.on('data', (d) => c.feed(d, (t) => handle(c, t)));
    socket.on('close', () => { c.closed = true; onClose(c); });
    socket.on('error', () => { c.closed = true; onClose(c); });
    c.send({ t: 'hello', id: c.id });
  });

  // heartbeat + housekeeping
  setInterval(() => {
    const now = Date.now();
    for (const c of clients) {
      if (now - c.lastSeen > 40_000) { c.close(1001); continue; }
      try { c.socket.write(frame(9, Buffer.alloc(0))); } catch { /* gone */ }
    }
    for (const [code, r] of rooms) if (now - r.created > 6 * 3600_000) { for (const m of r.members.values()) m.close(1001); rooms.delete(code); }
    for (const [ip, f] of joinFails) if (f.until && f.until < now) joinFails.delete(ip);
  }, 15_000).unref();
}

export const roomStats = () => ({ rooms: rooms.size, clients: clients.size });
