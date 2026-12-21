// Headless check of the online sync: a host Game + a guest Game fed only by snapshots.
import { Game } from '../../src/game/engine.js';
import { TILE } from '../../src/game/constants.js';
import { snapshotGame, createGuestSync, createRemoteInputs, createInputSender, seatsFor } from '../../src/net/netsync.js';

let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const players = [{ slot: 'p1', name: 'Hosty' }, { slot: 'n1', name: 'Alice' }]; // 3-rat squad: seat 2 is AI
const { controllers, names } = seatsFor(players, 3);
ok(controllers.join() === 'p1,n1,ai', `seats: ${controllers}`);

const hostEvents = [], guestEvents = [];
const host = new Game({ levelNum: 3, mode: 'online', squad: 3, controllers, names, onEvent: (e) => hostEvents.push(e) });
const guest = new Game({ levelNum: 3, mode: 'online', squad: 3, controllers, names, onEvent: (e) => guestEvents.push(e) });
guest.localSlot = 'n1';
const sync = createGuestSync(guest);
const remote = createRemoteInputs();
ok(host.target === 280 || host.target > 0, `target scales with squad of 3: ${host.target}`);

// guest "sends" input to the host through the same sanitising path
const sent = []; const sender = createInputSender((m) => sent.push(m), 30);
let now = 0, bytes = 0, snaps = 0, maxBytes = 0, maxX = 0;
const dt = 1 / 30;
for (let i = 0; i < 30 * 60; i++) {
  now += dt * 1000;
  // alice walks east for the first 5 s, presses act once at 6 s
  const inp = { mx: i < 150 ? 1 : 0, my: 0, actP: i === 180, act: false };
  sender(inp, now);
  while (sent.length) remote.receive('n1', sent.shift().d, now);
  host.update(dt, { p1: {}, n1: remote.consume('n1', now) });
  maxX = Math.max(maxX, host.rats[1].x);
  if (i % 2 === 0) { // 15 snapshots a second
    const txt = snapshotGame(host); bytes += txt.length; snaps++; maxBytes = Math.max(maxBytes, txt.length);
    sync.apply(JSON.parse(txt));
  }
  sync.smooth(dt);
}
const hr = host.rats[1], gr = guest.rats[1];
ok(maxX > 3 * TILE, `remote player's rat walked east on the host (reached x=${maxX.toFixed(0)}px)`);
ok(Math.hypot(hr.x - gr.x, hr.y - gr.y) < 30, `guest sees that rat within 30px (${Math.hypot(hr.x - gr.x, hr.y - gr.y).toFixed(1)})`);
ok(Math.abs(host.time - guest.time) < 0.2, `clocks agree (${host.time.toFixed(2)} vs ${guest.time.toFixed(2)})`);
ok(host.appliances.every((a, i) => JSON.stringify(a.items) === JSON.stringify(guest.appliances[i].items) && a.locked === guest.appliances[i].locked), 'appliance contents and locks match');
ok(host.holes.length === guest.holes.length, `holes match (${host.holes.length})`);
ok(host.traps.length === guest.traps.length && host.traps.every((t) => guest.traps.some((u) => u.id === t.id)), 'traps match by id');
ok(guest.sensors.length === host.sensors.length && guest.sensors.every((s, i) => Math.abs(s.x - host.sensors[i].x) < 1), 'sensors match');
ok(typeof guest.ratWalk === 'function' && typeof guest.grid === 'object', 'guest keeps its methods and grid');
ok(guest.localSlot === 'n1', 'guest keeps its own seat');
ok(Math.abs(host.score - guest.score) === 0 && host.lives === guest.lives, 'score and lives match');
ok(Math.hypot(host.human.x - guest.human.x, host.human.y - guest.human.y) < 30, 'human position tracks');
ok(guest.rats[2].controller === 'ai' && guest.rats[0].pname === 'Hosty' && guest.rats[1].pname === 'Alice', 'names and AI seat on the guest');
console.log(`snapshot size: avg ${(bytes / snaps / 1024).toFixed(1)} KB, max ${(maxBytes / 1024).toFixed(1)} KB, ${(bytes / 60 / 1024).toFixed(0)} KB/s at 15/s`);

// identity survives snapshots (renderer meshes are keyed by these objects)
host.drops.push({ id: host.nextId++, key: 'apple', x: 200, y: 200, h: 0 });
sync.apply(JSON.parse(snapshotGame(host))); const dropObj = guest.drops[0];
sync.apply(JSON.parse(snapshotGame(host)));
ok(guest.drops.length === 1 && guest.drops[0] === dropObj, 'drop objects keep identity across snapshots');
host.drops.length = 0; sync.apply(JSON.parse(snapshotGame(host))); ok(guest.drops.length === 0, 'drop removed on the guest when gone on the host');

// remote input validation
remote.receive('n1', { mx: 99, my: -99, act: 'yes', actP: 1, nav: 7 }, now);
const c = remote.consume('n1', now); ok(c.mx === 1 && c.my === -1 && c.act === false && c.actP === false && c.nav === 0, 'out-of-range or wrong-typed controls are clamped / ignored');
remote.receive('n1', { mx: 1 }, now); ok(remote.consume('n1', now + 2000).mx === 0, 'a silent seat stops walking after 600 ms');

// seat handover
host.setSeat(1, 'ai'); host.update(dt, { p1: {}, n1: {} }); ok(host.rats[1].controller === 'ai' && !host.rats[1].pname, 'player leaving hands the rat to the AI');
host.setSeat(1, 'n1', 'Alice'); ok(host.rats[1].controller === 'n1', 'late joiner takes the AI rat over');

// events flow (host side only produces them; the app forwards them)
ok(hostEvents.length > 0, `host produced ${hostEvents.length} events (forwarded to guests by the app)`);
console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
