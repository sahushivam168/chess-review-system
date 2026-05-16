import { Schema, model } from "mongoose";

const reviewSubjectSchema = new Schema(
  {
    username: { type: String, required: true, unique: true, lowercase: true, trim: true },
    profile: { type: Schema.Types.Mixed, default: {} },
    stats: { type: Schema.Types.Mixed, default: {} },
    archivesFetched: { type: [String], default: [] },
    lastSyncedAt: { type: Date },
  },
  { timestamps: true },
);

export const ReviewSubject = model("ReviewSubject", reviewSubjectSchema);
