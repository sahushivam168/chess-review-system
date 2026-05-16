import { Schema, model } from "mongoose";

const sideSchema = new Schema(
  {
    username: { type: String, required: true },
    rating: { type: Number, required: true },
    result: { type: String, required: true },
  },
  { _id: false },
);

const gameSchema = new Schema(
  {
    chessComUuid: { type: String, required: true, unique: true, index: true },
    subjectUsername: { type: String, required: true, lowercase: true, index: true },
    playedAt: { type: Date, required: true, index: true },
    timeControl: { type: String, required: true },
    timeClass: { type: String, required: true },
    rated: { type: Boolean, default: true },
    rules: { type: String, default: "chess" },
    white: { type: sideSchema, required: true },
    black: { type: sideSchema, required: true },
    eco: { type: String },
    opening: { type: String },
    pgn: { type: String, required: true },
    fen: { type: String },
    url: { type: String },
  },
  { timestamps: true },
);

gameSchema.index({ subjectUsername: 1, playedAt: -1 });

export const Game = model("Game", gameSchema);
