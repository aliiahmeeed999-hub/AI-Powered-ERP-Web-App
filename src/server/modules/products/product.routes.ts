import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { authorize } from "../../middleware/authorize.js";
import { asyncHandler } from "../../middleware/errorHandler.js";
import { validateBody, validateQuery } from "../../middleware/validate.js";
import { requireOrganizationId } from "../../lib/orgContext.js";
import { PERMISSIONS } from "../rbac/permissions.js";
import {
  createProductSchema,
  updateProductSchema,
  productSearchSchema,
  importPreviewSchema,
  importApplySchema,
} from "./product.dto.js";
import * as productService from "./product.service.js";

const router = Router();

router.use(authenticate);

router.get(
  "/",
  authorize(PERMISSIONS.PRODUCTS_READ),
  validateQuery(productSearchSchema),
  asyncHandler(async (req, res) => {
    const orgId = requireOrganizationId(req.user!.organizationId);
    const { search } = req.query as { search?: string };
    res.json(await productService.listProducts(orgId, search));
  }),
);

router.post(
  "/sync-catalog",
  authorize(PERMISSIONS.PRODUCTS_WRITE),
  asyncHandler(async (req, res) => {
    const orgId = requireOrganizationId(req.user!.organizationId);
    res.json(await productService.syncCatalogFromFile(orgId));
  }),
);

router.post(
  "/import/preview",
  authorize(PERMISSIONS.PRODUCTS_WRITE),
  validateBody(importPreviewSchema),
  asyncHandler(async (req, res) => {
    const orgId = requireOrganizationId(req.user!.organizationId);
    const { rows } = req.body as { rows: { code: string; name: string; price?: number | null }[] };
    res.json(await productService.previewProductCodeImport(orgId, rows));
  }),
);

router.post(
  "/import/apply",
  authorize(PERMISSIONS.PRODUCTS_WRITE),
  validateBody(importApplySchema),
  asyncHandler(async (req, res) => {
    const orgId = requireOrganizationId(req.user!.organizationId);
    res.json(await productService.applyProductCodeImport(orgId, req.body));
  }),
);

router.post(
  "/",
  authorize(PERMISSIONS.PRODUCTS_WRITE),
  validateBody(createProductSchema),
  asyncHandler(async (req, res) => {
    const orgId = requireOrganizationId(req.user!.organizationId);
    const product = await productService.createProduct(orgId, req.body);
    res.status(201).json(product);
  }),
);

router.patch(
  "/:id",
  authorize(PERMISSIONS.PRODUCTS_WRITE),
  validateBody(updateProductSchema),
  asyncHandler(async (req, res) => {
    const orgId = requireOrganizationId(req.user!.organizationId);
    res.json(await productService.updateProduct(orgId, String(req.params.id), req.body));
  }),
);

router.delete(
  "/:id",
  authorize(PERMISSIONS.PRODUCTS_DELETE),
  asyncHandler(async (req, res) => {
    const orgId = requireOrganizationId(req.user!.organizationId);
    res.json(await productService.deleteProduct(orgId, String(req.params.id)));
  }),
);

export default router;
