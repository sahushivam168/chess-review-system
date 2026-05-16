import { Router } from "express";
import bcrypt from "bcryptjs";
import { LoginRequest } from "@chess-review/shared";
import { Admin } from "../models/Admin.js";
import { COOKIE_NAME, requireAuth, signSession } from "../middleware/auth.js";
import { HttpError } from "../middleware/errors.js";
import { loginLimiter } from "../middleware/rateLimit.js";
import { config } from "../config.js";

export const authRouter: Router = Router();

authRouter.post("/login", loginLimiter, async (req, res, next) => {
  try {
    const { email, password } = LoginRequest.parse(req.body);
    const admin = await Admin.findOne({ email: email.toLowerCase() });
    if (!admin || !admin.isActive) throw new HttpError(401, "Invalid credentials");
    const ok = await bcrypt.compare(password, admin.passwordHash);
    if (!ok) throw new HttpError(401, "Invalid credentials");
    admin.lastLoginAt = new Date();
    await admin.save();

    const token = signSession({
      sub: String(admin._id),
      email: admin.email,
      name: admin.displayName,
    });
    res.cookie(COOKIE_NAME, token, {
      httpOnly: true,
      secure: config.cookieSecure,
      sameSite: "lax",
      maxAge: 8 * 60 * 60 * 1000,
      path: "/",
    });
    res.json({
      id: String(admin._id),
      email: admin.email,
      displayName: admin.displayName,
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post("/logout", (_req, res) => {
  res.clearCookie(COOKIE_NAME, { path: "/" });
  res.json({ ok: true });
});

authRouter.get("/me", requireAuth, (req, res) => {
  res.json(req.admin);
});
