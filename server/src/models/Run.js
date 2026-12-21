import mongoose from 'mongoose';

const runSchema = new mongoose.Schema(
  {
    player: { type: mongoose.Schema.Types.ObjectId, ref: 'Player', required: true, index: true },
    playerName: { type: String, required: true },
    level: { type: Number, required: true, index: true },
    mode: { type: String, enum: ['solo', 'squad', 'coop', 'online'], required: true },
    score: { type: Number, required: true },
    stars: { type: Number, default: 0 },
    won: { type: Boolean, default: false },
    stolen: { type: Number, default: 0 },
    caught: { type: Number, default: 0 },
  },
  { timestamps: true }
);

runSchema.index({ level: 1, score: -1 });

export default mongoose.model('Run', runSchema);
