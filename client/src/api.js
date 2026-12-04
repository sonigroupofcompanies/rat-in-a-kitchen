// Talks to the Express/MongoDB API. Falls back to localStorage if the server is down,
// so the game is always playable.
const KEY = 'rik-player';
const MAX_LEVEL = 12;

const load = () => {
  try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; }
};
const save = (p) => {
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* ignore */ }
  return p;
};

async function req(path, opts = {}) {
  const r = await fetch(`/api${path}`, { headers: { 'Content-Type': 'application/json' }, ...opts });
  if (!r.ok) {
    const err = new Error((await r.json().catch(() => ({}))).error || r.statusText);
    err.status = r.status;
    throw err;
  }
  return r.json();
}

const norm = (p, offline = false) => ({ ...p, id: p.id || p._id, best: p.best || {}, offline });

export const savedPlayer = load;

export async function serverStatus() {
  try { return await req('/health'); } catch { return { ok: false, db: 'offline' }; }
}

export async function login(name) {
  try {
    return save(norm(await req('/players', { method: 'POST', body: JSON.stringify({ name }) })));
  } catch (e) {
    if (e.status === 400) throw e; // bad name — show it to the player
    const prev = load();
    if (prev && prev.offline && prev.name.toLowerCase() === name.toLowerCase()) return prev;
    return save({ id: 'local', name, unlockedLevel: 1, best: {}, totalBest: 0, totalStars: 0, offline: true });
  }
}

export async function refresh(player) {
  if (!player || player.offline) return player;
  try { return save(norm(await req(`/players/${player.id}`))); } catch { return player; }
}

function applyLocal(p, run) {
  const next = { ...p, best: { ...p.best } };
  if (run.won) next.unlockedLevel = Math.min(MAX_LEVEL, Math.max(p.unlockedLevel, run.level + 1));
  const prev = next.best[run.level] || { score: 0, stars: 0 };
  next.best[run.level] = { score: Math.max(prev.score, run.won ? run.score : 0), stars: Math.max(prev.stars, run.stars) };
  return next;
}

export async function saveRun(player, run) {
  if (!player.offline) {
    try { return save(norm(await req(`/players/${player.id}/runs`, { method: 'POST', body: JSON.stringify(run) }))); } catch { /* fall through */ }
  }
  return save(applyLocal(player, run));
}

export async function leaderboard(level, mode) {
  const q = new URLSearchParams();
  if (level) q.set('level', level);
  if (mode) q.set('mode', mode);
  return req(`/leaderboard?${q}`);
}

export function logout() {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
}
