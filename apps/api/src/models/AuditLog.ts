import { Schema, model } from "mongoose";

const auditLogSchema = new Schema(
  {
    adminId: { type: Schema.Types.ObjectId, ref: "Admin" },
    action: { type: String, required: true },
    target: { type: String },
    metadata: { type: Schema.Types.Mixed },
    ipHash: { type: String },
    ts: { type: Date, default: Date.now },
  },
  { timestamps: false },
);

export const AuditLog = model("AuditLog", auditLogSchema);
