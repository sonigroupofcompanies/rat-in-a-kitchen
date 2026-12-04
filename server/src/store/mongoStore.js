import Player from '../models/Player.js';
import Run from '../models/Run.js';
import { applyRun } from './progress.js';

const toPlain = (doc) => {
  const o = doc.toObject({ flattenMaps: true });
  return { ...o, id: String(o._id), best: o.best || {} };
};

export const mongoStore = {
  kind: 'mongodb',
  async upsertPlayer(name) {
    const nameKey = name.toLowerCase();
    let p = await Player.findOne({ nameKey });
    if (!p) p = await Player.create({ name, nameKey });
    return toPlain(p);
  },
  async getPlayer(id) {
    if (!id.match(/^[a-f0-9]{24}$/i)) return null;
    const p = await Player.findById(id);
    return p ? toPlain(p) : null;
  },
  async saveRun(playerId, run) {
    const p = await Player.findById(playerId);
    if (!p) return null;
    await Run.create({ ...run, player: p._id, playerName: p.name });
    const plain = applyRun(toPlain(p), run);
    p.set({
      unlockedLevel: plain.unlockedLevel,
      best: plain.best,
      totalBest: plain.totalBest,
      totalStars: plain.totalStars,
      gamesPlayed: plain.gamesPlayed,
      foodStolen: plain.foodStolen,
    });
    await p.save();
    return toPlain(p);
  },
  async leaderboard({ level, mode, limit = 10 }) {
    if (level) {
      const q = { level, won: true };
      if (mode) q.mode = mode;
      const runs = await Run.find(q).sort({ score: -1, createdAt: 1 }).limit(limit).lean();
      return runs.map((r) => ({ name: r.playerName, score: r.score, stars: r.stars, mode: r.mode, at: r.createdAt }));
    }
    const players = await Player.find({ totalBest: { $gt: 0 } }).sort({ totalBest: -1 }).limit(limit).lean();
    return players.map((p) => ({ name: p.name, score: p.totalBest, stars: p.totalStars, level: p.unlockedLevel }));
  },
};
