import { Schema, model } from "mongoose";

const tablebaseCacheSchema = new Schema(
  {
    fen: { type: String, required: true, unique: true, index: true },
    response: { type: Schema.Types.Mixed, required: true },
  },
  { timestamps: true },
);

export const TablebaseCache = model("TablebaseCache", tablebaseCacheSchema);
