// Every level the human stays awake longer, places more traps and adds new defences.
export const LEVELS = [
  { n: 1, name: 'First Nibble', intro: 'The human sleeps like a log. Grab what you can and run back to the hole!',
    duration: 120, target: 80, cycle: 45, awake: 0.22, snap: 1, glue: 0, locked: 0, sensors: 0, cat: false,
    digs: 3, humanSpeed: 72, chaseSpeed: 118, vision: 6, trapEvery: 0, maxTraps: 2, heavy: 0.15 },
  { n: 2, name: 'Midnight Snack', intro: 'Glue traps appeared. Stuck? Mash the arrow keys — or let a friend pull you out.',
    duration: 135, target: 110, cycle: 42, awake: 0.30, snap: 2, glue: 1, locked: 0, sensors: 0, cat: false,
    digs: 3, humanSpeed: 76, chaseSpeed: 122, vision: 6.5, trapEvery: 14, maxTraps: 5, heavy: 0.2 },
  { n: 3, name: 'Child Locks', intro: 'A cupboard is locked 🔒. Two rats break it fast — one rat alone takes ages.',
    duration: 150, target: 140, cycle: 40, awake: 0.4, snap: 2, glue: 2, locked: 1, sensors: 0, cat: false,
    digs: 3, humanSpeed: 80, chaseSpeed: 126, vision: 7, trapEvery: 11, maxTraps: 6, heavy: 0.25 },
  { n: 4, name: 'Motion Sensors', intro: 'Sensor lamps flash when you pass in the dark and make the human suspicious.',
    duration: 160, target: 170, cycle: 40, awake: 0.46, snap: 3, glue: 2, locked: 1, sensors: 2, cat: false,
    digs: 2, humanSpeed: 84, chaseSpeed: 130, vision: 7, trapEvery: 10, maxTraps: 7, heavy: 0.28 },
  { n: 5, name: 'The Cat Arrives', intro: 'The human got a cat 🐈. Cats can’t follow you under the table or into holes.',
    duration: 170, target: 195, cycle: 38, awake: 0.42, snap: 3, glue: 2, locked: 2, sensors: 2, cat: true,
    digs: 2, humanSpeed: 86, chaseSpeed: 132, vision: 7.5, trapEvery: 9, maxTraps: 8, heavy: 0.3 },
  { n: 6, name: 'Heavy Feast', intro: 'Big food everywhere. Heavy items are slow alone — team up to carry them!',
    duration: 180, target: 220, cycle: 38, awake: 0.48, snap: 4, glue: 3, locked: 2, sensors: 3, cat: true,
    digs: 2, humanSpeed: 90, chaseSpeed: 136, vision: 8, trapEvery: 8, maxTraps: 9, heavy: 0.45 },
  { n: 7, name: 'Insomniac', intro: 'The human barely sleeps now. Use tunnels and the table to stay hidden.',
    duration: 195, target: 235, cycle: 36, awake: 0.55, snap: 4, glue: 3, locked: 3, sensors: 3, cat: true,
    digs: 2, humanSpeed: 94, chaseSpeed: 140, vision: 8.5, trapEvery: 7, maxTraps: 10, heavy: 0.4 },
  { n: 8, name: 'Fortress Kitchen', intro: 'Every defence at once. Only the bravest rats eat tonight.',
    duration: 205, target: 275, cycle: 36, awake: 0.62, snap: 5, glue: 4, locked: 3, sensors: 4, cat: true,
    digs: 1, humanSpeed: 98, chaseSpeed: 145, vision: 9, trapEvery: 6, maxTraps: 12, heavy: 0.4 },
  { n: 9, name: 'Robot Vacuum', intro: 'A robot vacuum 🤖 roams the floor. It bumps rats silly and gobbles up any food you drop.',
    duration: 210, target: 315, cycle: 36, awake: 0.5, snap: 4, glue: 3, locked: 2, sensors: 3, cat: false, vacuum: true,
    digs: 2, humanSpeed: 96, chaseSpeed: 142, vision: 8.5, trapEvery: 7, maxTraps: 10, heavy: 0.4, stockMul: 1.2 },
  { n: 10, name: 'Night Shift', intro: 'Cat AND vacuum on patrol. Sprint (Shift) past them — but your stamina runs out.',
    duration: 220, target: 325, cycle: 36, awake: 0.62, snap: 5, glue: 3, locked: 3, sensors: 4, cat: true, vacuum: true,
    digs: 2, humanSpeed: 100, chaseSpeed: 146, vision: 9, trapEvery: 6, maxTraps: 12, heavy: 0.4, stockMul: 1.4 },
  { n: 11, name: 'Holiday Feast', intro: 'The kitchen is stuffed for a party. Huge food everywhere — carry it as a team!',
    duration: 235, target: 360, cycle: 34, awake: 0.66, snap: 5, glue: 4, locked: 3, sensors: 4, cat: true, vacuum: true,
    digs: 2, humanSpeed: 102, chaseSpeed: 148, vision: 9.5, trapEvery: 6, maxTraps: 13, heavy: 0.65, stockMul: 1.5 },
  { n: 12, name: 'The Great Heist', intro: 'The human barely sleeps. Every trap, every guard. Pull off the heist of the century.',
    duration: 250, target: 390, cycle: 34, awake: 0.75, snap: 6, glue: 5, locked: 4, sensors: 5, cat: true, vacuum: true,
    digs: 1, humanSpeed: 106, chaseSpeed: 152, vision: 10, trapEvery: 5, maxTraps: 15, heavy: 0.5, stockMul: 1.5 },
];

/** Returns [start, end] seconds of each window when the human is awake. */
export function awakeWindows(level) {
  const out = [];
  const awakeLen = level.cycle * level.awake;
  let t = level.cycle - awakeLen;
  while (t < level.duration) {
    out.push([t, Math.min(level.duration, t + awakeLen)]);
    t += level.cycle;
  }
  return out;
}
