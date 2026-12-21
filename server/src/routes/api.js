import { Router } from 'express';
import { cleanName, MAX_LEVEL } from '../store/progress.js';

export default function apiRouter(getStore) {
  const r = Router();
  const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

  r.get('/health', (req, res) => res.json({ ok: true, db: getStore().kind }));

  r.post('/players', wrap(async (req, res) => {
    const name = cleanName(req.body?.name);
    if (name.length < 2) return res.status(400).json({ error: 'Name must be at least 2 letters' });
    res.json(await getStore().upsertPlayer(name));
  }));

  r.get('/players/:id', wrap(async (req, res) => {
    const p = await getStore().getPlayer(req.params.id);
    if (!p) return res.status(404).json({ error: 'Player not found' });
    res.json(p);
  }));

  r.post('/players/:id/runs', wrap(async (req, res) => {
    const b = req.body || {};
    const level = Number(b.level);
    const mode = ['solo', 'squad', 'coop', 'online'].includes(b.mode) ? b.mode : null;
    if (!Number.isInteger(level) || level < 1 || level > MAX_LEVEL || !mode) {
      return res.status(400).json({ error: 'Invalid run' });
    }
    const run = {
      level,
      mode,
      score: Math.max(0, Math.min(5000, Math.round(Number(b.score) || 0))),
      stars: Math.max(0, Math.min(3, Math.round(Number(b.stars) || 0))),
      won: Boolean(b.won),
      stolen: Math.max(0, Math.min(200, Math.round(Number(b.stolen) || 0))),
      caught: Math.max(0, Math.min(50, Math.round(Number(b.caught) || 0))),
    };
    const p = await getStore().saveRun(req.params.id, run);
    if (!p) return res.status(404).json({ error: 'Player not found' });
    res.json(p);
  }));

  r.get('/leaderboard', wrap(async (req, res) => {
    const level = req.query.level ? Number(req.query.level) : null;
    const mode = ['solo', 'squad', 'coop', 'online'].includes(req.query.mode) ? req.query.mode : null;
    res.json(await getStore().leaderboard({ level, mode, limit: 10 }));
  }));

  return r;
}
