import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { authorize } from "../../middleware/authorize.js";
import { asyncHandler } from "../../middleware/errorHandler.js";
import { validateBody, validateQuery } from "../../middleware/validate.js";
import { requireOrganizationId } from "../../lib/orgContext.js";
import { PERMISSIONS } from "../rbac/permissions.js";
import {
  createClientSchema,
  updateClientSchema,
  clientSearchSchema,
} from "./client.dto.js";
import * as clientService from "./client.service.js";

const router = Router();

router.use(authenticate);

router.get(
  "/",
  authorize(PERMISSIONS.CLIENTS_READ),
  validateQuery(clientSearchSchema),
  asyncHandler(async (req, res) => {
    const orgId = requireOrganizationId(req.user!.organizationId);
    const { search } = req.query as { search?: string };
    res.json(await clientService.listClients(orgId, search));
  }),
);

router.get(
  "/:id",
  authorize(PERMISSIONS.CLIENTS_READ),
  asyncHandler(async (req, res) => {
    const orgId = requireOrganizationId(req.user!.organizationId);
    res.json(await clientService.getClient(orgId, String(req.params.id)));
  }),
);

router.post(
  "/",
  authorize(PERMISSIONS.CLIENTS_WRITE),
  validateBody(createClientSchema),
  asyncHandler(async (req, res) => {
    const orgId = requireOrganizationId(req.user!.organizationId);
    const client = await clientService.createClient(orgId, req.body);
    res.status(201).json(client);
  }),
);

router.patch(
  "/:id",
  authorize(PERMISSIONS.CLIENTS_WRITE),
  validateBody(updateClientSchema),
  asyncHandler(async (req, res) => {
    const orgId = requireOrganizationId(req.user!.organizationId);
    res.json(await clientService.updateClient(orgId, String(req.params.id), req.body));
  }),
);

router.delete(
  "/:id",
  authorize(PERMISSIONS.CLIENTS_DELETE),
  asyncHandler(async (req, res) => {
    const orgId = requireOrganizationId(req.user!.organizationId);
    res.json(await clientService.deleteClient(orgId, String(req.params.id)));
  }),
);

export default router;
