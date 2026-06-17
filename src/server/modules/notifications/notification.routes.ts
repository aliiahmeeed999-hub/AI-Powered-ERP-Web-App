import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { authorize } from "../../middleware/authorize.js";
import { asyncHandler } from "../../middleware/errorHandler.js";
import { requireOrganizationId } from "../../lib/orgContext.js";
import { PERMISSIONS } from "../rbac/permissions.js";
import * as notificationService from "./notification.service.js";

const router = Router();

router.use(authenticate);

router.get(
  "/",
  authorize(PERMISSIONS.NOTIFICATIONS_READ),
  asyncHandler(async (req, res) => {
    const orgId = requireOrganizationId(req.user!.organizationId);
    res.json(await notificationService.listNotifications(orgId, req.user!.id));
  }),
);

router.patch(
  "/:id/read",
  authorize(PERMISSIONS.NOTIFICATIONS_READ),
  asyncHandler(async (req, res) => {
    const orgId = requireOrganizationId(req.user!.organizationId);
    res.json(
      await notificationService.markNotificationRead(orgId, req.user!.id, String(req.params.id)),
    );
  }),
);

router.patch(
  "/read-all",
  authorize(PERMISSIONS.NOTIFICATIONS_READ),
  asyncHandler(async (req, res) => {
    const orgId = requireOrganizationId(req.user!.organizationId);
    res.json(await notificationService.markAllNotificationsRead(orgId, req.user!.id));
  }),
);

export default router;
