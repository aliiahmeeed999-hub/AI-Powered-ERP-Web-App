import { Router } from "express";
import { z } from "zod";
import { authenticate } from "../../middleware/authenticate.js";
import { authorize } from "../../middleware/authorize.js";
import { asyncHandler } from "../../middleware/errorHandler.js";
import { validateQuery } from "../../middleware/validate.js";
import { requireOrganizationId } from "../../lib/orgContext.js";
import { PERMISSIONS } from "../rbac/permissions.js";
import * as searchService from "./search.service.js";

const searchQuerySchema = z.object({
  q: z.string().optional(),
});

const router = Router();

router.use(authenticate);

router.get(
  "/",
  authorize(PERMISSIONS.CLIENTS_READ),
  validateQuery(searchQuerySchema),
  asyncHandler(async (req, res) => {
    const orgId = requireOrganizationId(req.user!.organizationId);
    const { q } = req.query as { q?: string };
    if (!q?.trim() || q.trim().length < 2) {
      res.json({ results: [] });
      return;
    }
    const results = await searchService.search(orgId, q);
    res.json({ results });
  }),
);

export default router;
