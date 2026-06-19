import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { authorize, requireAdmin } from "../../middleware/authorize.js";
import { asyncHandler } from "../../middleware/errorHandler.js";
import { validateBody } from "../../middleware/validate.js";
import { requireOrganizationId } from "../../lib/orgContext.js";
import { PERMISSIONS } from "../rbac/permissions.js";
import { createUserSchema, updateUserSchema } from "./users.dto.js";
import * as usersService from "./users.service.js";

const router = Router();

router.use(authenticate);

router.get(
  "/",
  authorize(PERMISSIONS.USERS_READ),
  asyncHandler(async (req, res) => {
    const orgId = requireOrganizationId(req.user!.organizationId);
    res.json(await usersService.listUsers(orgId));
  }),
);

router.post(
  "/",
  requireAdmin,
  authorize(PERMISSIONS.USERS_WRITE),
  validateBody(createUserSchema),
  asyncHandler(async (req, res) => {
    const orgId = requireOrganizationId(req.user!.organizationId);
    const user = await usersService.createUser(orgId, req.body);
    res.status(201).json(user);
  }),
);

router.patch(
  "/:id",
  requireAdmin,
  authorize(PERMISSIONS.USERS_WRITE),
  validateBody(updateUserSchema),
  asyncHandler(async (req, res) => {
    const orgId = requireOrganizationId(req.user!.organizationId);
    res.json(await usersService.updateUser(orgId, String(req.params.id), req.body));
  }),
);

export default router;
