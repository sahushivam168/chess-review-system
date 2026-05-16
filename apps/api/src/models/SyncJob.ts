import { Schema, model } from "mongoose";

const syncJobSchema = new Schema(
  {
    adminId: { type: Schema.Types.ObjectId, ref: "Admin", required: true },
    username: { type: String, required: true, lowercase: true, index: true },
    status: {
      type: String,
      enum: ["pending", "running", "completed", "failed"],
      default: "pending",
    },
    monthsTotal: { type: Number, default: 0 },
    monthsDone: { type: Number, default: 0 },
    gamesIngested: { type: Number, default: 0 },
    error: { type: String },
    startedAt: { type: Date, default: Date.now },
    finishedAt: { type: Date },
  },
  { timestamps: false },
);

export const SyncJob = model("SyncJob", syncJobSchema);
