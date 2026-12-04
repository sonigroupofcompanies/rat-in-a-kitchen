import mongoose from 'mongoose';

const bestSchema = new mongoose.Schema(
  { score: { type: Number, default: 0 }, stars: { type: Number, default: 0 } },
  { _id: false }
);

const playerSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 20 },
    nameKey: { type: String, required: true, unique: true, index: true },
    unlockedLevel: { type: Number, default: 1 },
    best: { type: Map, of: bestSchema, default: {} },
    totalBest: { type: Number, default: 0 },
    totalStars: { type: Number, default: 0 },
    gamesPlayed: { type: Number, default: 0 },
    foodStolen: { type: Number, default: 0 },
  },
  { timestamps: true }
);

export default mongoose.model('Player', playerSchema);
