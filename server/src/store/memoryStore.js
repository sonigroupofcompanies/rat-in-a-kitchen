import crypto from 'node:crypto';
import { applyRun } from './progress.js';

// Fallback used when MongoDB is unreachable. Data lives only while the server runs.
const players = new Map();
const runs = [];

export const memoryStore = {
  kind: 'memory',
  async upsertPlayer(name) {
    const nameKey = name.toLowerCase();
    let p = [...players.values()].find((x) => x.nameKey === nameKey);
    if (!p) {
      p = { id: crypto.randomUUID(), name, nameKey, unlockedLevel: 1, best: {}, totalBest: 0, totalStars: 0, gamesPlayed: 0, foodStolen: 0 };
      players.set(p.id, p);
    }
    return { ...p, _id: p.id };
  },
  async getPlayer(id) {
    const p = players.get(id);
    return p ? { ...p, _id: p.id } : null;
  },
  async saveRun(playerId, run) {
    const p = players.get(playerId);
    if (!p) return null;
    runs.push({ ...run, playerName: p.name, at: new Date() });
    applyRun(p, run);
    return { ...p, _id: p.id };
  },
  async leaderboard({ level, mode, limit = 10 }) {
    if (level) {
      return runs
        .filter((r) => r.level === level && r.won && (!mode || r.mode === mode))
        .sort((a, b) => b.score - a.score)
        .slice(0, limit)
        .map((r) => ({ name: r.playerName, score: r.score, stars: r.stars, mode: r.mode, at: r.at }));
    }
    return [...players.values()]
      .filter((p) => p.totalBest > 0)
      .sort((a, b) => b.totalBest - a.totalBest)
      .slice(0, limit)
      .map((p) => ({ name: p.name, score: p.totalBest, stars: p.totalStars, level: p.unlockedLevel }));
  },
};
