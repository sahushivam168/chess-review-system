import type { RequestHandler } from "express";
import jwt from "jsonwebtoken";
import { config } from "../config.js";
import { Admin } from "../models/Admin.js";
import { HttpError } from "./errors.js";

export interface AuthedRequest {
  admin: { id: string; email: string; displayName: string };
}

declare module "express-serve-static-core" {
  interface Request {
    admin?: AuthedRequest["admin"];
  }
}

export const COOKIE_NAME = "cr_session";

export interface JwtPayload {
  sub: string;
  email: string;
  name: string;
}

export function signSession(payload: JwtPayload): string {
  return jwt.sign(payload, config.jwtSecret, { expiresIn: config.jwtTtl as any });
}

export const requireAuth: RequestHandler = async (req, _res, next) => {
  const token = req.cookies?.[COOKIE_NAME];
  if (!token) return next(new HttpError(401, "Not authenticated"));
  try {
    const decoded = jwt.verify(token, config.jwtSecret) as JwtPayload;
    const admin = await Admin.findById(decoded.sub).lean();
    if (!admin || !admin.isActive) return next(new HttpError(401, "Session invalid"));
    req.admin = {
      id: String(admin._id),
      email: admin.email,
      displayName: admin.displayName,
    };
    next();
  } catch {
    next(new HttpError(401, "Session expired"));
  }
};
