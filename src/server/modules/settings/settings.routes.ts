import { Router } from "express";
import multer from "multer";
import fs from "fs";
import path from "path";
import { authenticate } from "../../middleware/authenticate.js";
import { authorize } from "../../middleware/authorize.js";
import { asyncHandler } from "../../middleware/errorHandler.js";
import { validateBody } from "../../middleware/validate.js";
import { requireOrganizationId } from "../../lib/orgContext.js";
import { PERMISSIONS } from "../rbac/permissions.js";
import { updateSettingsSchema } from "./settings.dto.js";
import * as settingsService from "./settings.service.js";

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype.startsWith("image/")) {
      cb(new Error("Seules les images sont acceptées"));
      return;
    }
    cb(null, true);
  },
});

router.use(authenticate);

router.get(
  "/",
  authorize(PERMISSIONS.SETTINGS_READ),
  asyncHandler(async (req, res) => {
    const orgId = requireOrganizationId(req.user!.organizationId);
    res.json(await settingsService.getSettings(orgId));
  }),
);

router.patch(
  "/",
  authorize(PERMISSIONS.SETTINGS_WRITE),
  validateBody(updateSettingsSchema),
  asyncHandler(async (req, res) => {
    const orgId = requireOrganizationId(req.user!.organizationId);
    res.json(await settingsService.updateSettings(orgId, req.body));
  }),
);

router.post(
  "/logo",
  authorize(PERMISSIONS.SETTINGS_WRITE),
  upload.single("logo"),
  asyncHandler(async (req, res) => {
    const orgId = requireOrganizationId(req.user!.organizationId);
    if (!req.file) {
      res.status(400).json({ error: "Fichier logo requis" });
      return;
    }

    const uploadsDir = path.join(process.cwd(), "storage", "uploads", orgId);
    fs.mkdirSync(uploadsDir, { recursive: true });

    const ext = req.file.mimetype === "image/png" ? "png" : "jpg";
    const filename = `logo.${ext}`;
    const filePath = path.join(uploadsDir, filename);
    fs.writeFileSync(filePath, req.file.buffer);

    const logoUrl = `/uploads/${orgId}/${filename}`;
    const settings = await settingsService.updateSettings(orgId, { companyLogoUrl: logoUrl });
    res.json({ logoUrl, settings });
  }),
);

export default router;
