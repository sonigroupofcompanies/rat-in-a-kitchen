export const TILE = 32;
export const COLS = 40;
export const ROWS = 22;
export const WIDTH = COLS * TILE; // 1280
export const HEIGHT = ROWS * TILE; // 704

// Tile types
export const FLOOR = 0;
export const WALL = 1;
export const SOLID = 2; // appliances, counters — blocks everyone and blocks sight
export const UNDER = 3; // table & chairs — rats can crawl under (and hide), humans/cats can't

export const RAT_RADIUS = 9;
export const RAT_SPEED = 150;
export const HUMAN_RADIUS = 12;
export const CAT_RADIUS = 11;

export const NEST_TILE = { x: 0, y: 18 };
export const DOOR_TILE = { x: 19, y: 21 };

export const MODES = {
  solo: { label: 'Solo Rat', rats: 1, targetMul: 1, desc: 'One rat, every crumb for yourself.' },
  coop: { label: '2-Player Co-op', rats: 2, targetMul: 1.5, desc: 'Two players, one keyboard: WASD + Arrows.' },
  online: { label: 'Online Squad', rats: 3, targetMul: 1.7, desc: 'Share a room code and raid the kitchen with up to 3 friends.' },
};
// online squads: target multiplier by squad size
export const ONLINE_MUL = { 2: 1.5, 3: 1.7, 4: 2.0 };

export const RAT_LOOKS = [
  { name: 'Nibbles', color: '#8a8580', belly: '#c9c2b8' },
  { name: 'Squeak', color: '#8c6a4c', belly: '#cdb497' },
  { name: 'Whiskers', color: '#ece6dc', belly: '#ffffff' },
  { name: 'Pip', color: '#b9825a', belly: '#e8cfae' },
];
