import { Schema, model } from "mongoose";

const explanationSchema = new Schema(
  {
    cacheKey: { type: String, required: true, unique: true, index: true },
    fen: { type: String, required: true },
    moveSan: { type: String, required: true },
    depth: { type: Number, required: true },
    promptVersion: { type: String, required: true },
    response: {
      summary: { type: String, required: true },
      why: { type: String, required: true },
      betterMove: {
        type: new Schema(
          { san: String, line: String, reason: String },
          { _id: false },
        ),
        default: undefined,
      },
    },
    model: { type: String, required: true },
    tokensIn: { type: Number, default: 0 },
    tokensOut: { type: Number, default: 0 },
    usdCost: { type: Number, default: 0 },
  },
  { timestamps: true },
);

export const Explanation = model("Explanation", explanationSchema);
