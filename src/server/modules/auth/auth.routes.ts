import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { asyncHandler } from "../../middleware/errorHandler.js";
import { validateBody } from "../../middleware/validate.js";
import {
  loginSchema,
  registerSchema,
  refreshSchema,
  updateProfileSchema,
} from "./auth.dto.js";
import * as authService from "./auth.service.js";

const router = Router();

function requestMeta(req: { headers: Record<string, string | string[] | undefined>; ip?: string }) {
  return {
    userAgent: typeof req.headers["user-agent"] === "string" ? req.headers["user-agent"] : undefined,
    ip: req.ip,
  };
}

router.post(
  "/login",
  validateBody(loginSchema),
  asyncHandler(async (req, res) => {
    const result = await authService.loginUser(req.body, requestMeta(req));
    res.json(result);
  }),
);

router.post(
  "/register",
  validateBody(registerSchema),
  asyncHandler(async (req, res) => {
    const result = await authService.registerUser(req.body, requestMeta(req));
    res.status(201).json(result);
  }),
);

router.post(
  "/refresh",
  validateBody(refreshSchema),
  asyncHandler(async (req, res) => {
    const result = await authService.refreshAccessToken(req.body.refreshToken, requestMeta(req));
    res.json(result);
  }),
);

router.post(
  "/logout",
  asyncHandler(async (req, res) => {
    const refreshToken = req.body?.refreshToken as string | undefined;
    await authService.logoutUser(refreshToken, req.user?.id);
    res.json({ ok: true });
  }),
);

router.get(
  "/me",
  authenticate,
  asyncHandler(async (req, res) => {
    const user = await authService.getCurrentUser(req.user!.id, req.user!.organizationId);
    res.json(user);
  }),
);

router.patch(
  "/me",
  authenticate,
  validateBody(updateProfileSchema),
  asyncHandler(async (req, res) => {
    const user = await authService.updateUserProfile(req.user!.id, req.body);
    res.json(user);
  }),
);

export default router;
