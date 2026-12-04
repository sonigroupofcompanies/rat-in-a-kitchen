export const MAX_LEVEL = 12;

/** Mutates a plain player object with the result of a run. */
export function applyRun(player, run) {
  player.gamesPlayed = (player.gamesPlayed || 0) + 1;
  player.foodStolen = (player.foodStolen || 0) + (run.stolen || 0);
  if (run.won) {
    player.unlockedLevel = Math.min(MAX_LEVEL, Math.max(player.unlockedLevel || 1, run.level + 1));
  }
  const key = String(run.level);
  const prev = player.best[key] || { score: 0, stars: 0 };
  player.best[key] = {
    score: Math.max(prev.score, run.won ? run.score : 0),
    stars: Math.max(prev.stars, run.stars || 0),
  };
  const all = Object.values(player.best);
  player.totalBest = all.reduce((s, b) => s + b.score, 0);
  player.totalStars = all.reduce((s, b) => s + b.stars, 0);
  return player;
}

export function cleanName(name) {
  return String(name || '').replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 20);
}
