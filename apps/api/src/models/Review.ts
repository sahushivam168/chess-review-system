import { Schema, model } from "mongoose";

const classificationSchema = new Schema(
  {
    ply: { type: Number, required: true },
    san: { type: String, required: true },
    fen: { type: String, required: true },
    evalBefore: { type: Number, required: true },
    evalAfter: { type: Number, required: true },
    cpLoss: { type: Number, required: true },
    label: { type: String, required: true },
    isCritical: { type: Boolean, default: false },
    missedWin: {
      type: new Schema(
        { suggestedSan: String, suggestedLine: String, suggestedEval: Number },
        { _id: false },
      ),
      default: undefined,
    },
  },
  { _id: false },
);

const reviewSchema = new Schema(
  {
    gameId: { type: Schema.Types.ObjectId, ref: "Game", required: true, index: true },
    depth: { type: Number, required: true },
    engineVersion: { type: String, default: "stockfish-17-wasm" },
    accuracy: {
      white: { type: Number, required: true },
      black: { type: Number, required: true },
    },
    classifications: { type: [classificationSchema], default: [] },
    criticalMoments: { type: [Number], default: [] },
    durationMs: { type: Number },
  },
  { timestamps: { createdAt: "computedAt", updatedAt: false } },
);

reviewSchema.index({ gameId: 1, depth: 1 }, { unique: true });

export const Review = model("Review", reviewSchema);
