import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { authorize } from "../../middleware/authorize.js";
import { asyncHandler } from "../../middleware/errorHandler.js";
import { validateBody } from "../../middleware/validate.js";
import { requireOrganizationId } from "../../lib/orgContext.js";
import { PERMISSIONS } from "../rbac/permissions.js";
import { updateSettingsSchema } from "./settings.dto.js";
import * as settingsService from "./settings.service.js";

const router = Router();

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

export default router;
