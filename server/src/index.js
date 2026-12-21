import { createRequire } from 'module';
const require = createRequire(import.meta.url);
import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import apiRouter from './routes/api.js';
import { attachRooms, roomStats } from './rooms.js';
import { mongoStore } from './store/mongoStore.js';
import { memoryStore } from './store/memoryStore.js';

const PORT = process.env.PORT || 4000;
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/rat-in-a-kitchen';

let store = memoryStore;

async function connectDb() {
  try {
    await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 3000 });
    store = mongoStore;
    console.log('🐀 Connected to MongoDB');
  } catch (err) {
    console.warn(`⚠️  MongoDB unavailable (${err.message}). Using in-memory store — progress resets when the server restarts.`);
  }
}

const app = express();
app.use(cors());
app.use(express.json({ limit: '20kb' }));
app.use('/api', apiRouter(() => store));
app.get('/api/online', (req, res) => res.json(roomStats()));

// Serve the built client in production
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dist = path.resolve(__dirname, '../../client/dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^\/(?!api).*/, (req, res) => res.sendFile(path.join(dist, 'index.html')));
}

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Server error' });
});

await connectDb();
const server = app.listen(PORT, () => console.log(`🍕 Rat in a Kitchen API on http://localhost:${PORT} (store: ${store.kind}) · rooms on ws://localhost:${PORT}/ws`));
attachRooms(server);
