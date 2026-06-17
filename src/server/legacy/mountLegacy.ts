import type { Express, Router } from "express";
import rateLimit from "express-rate-limit";
import { createRequire } from "module";
import { fileURLToPath } from "url";
import { env } from "../config/env.js";
import { logger } from "../lib/logger.js";

const require = createRequire(fileURLToPath(import.meta.url));
const aiLimiter = rateLimit({ windowMs: 60 * 1000, max: 20 });

export type LegacyModule =
  | "clients"
  | "products"
  | "documents"
  | "settings"
  | "notifications"
  | "dashboard"
  | "analytics"
  | "search"
  | "users"
  | "ai";

export interface LegacyMountOptions {
  /** Modules already served by PostgreSQL — skip legacy SQLite routes */
  skipModules?: LegacyModule[];
}

/**
 * Mount legacy SQLite Express routes for modules not yet migrated to PostgreSQL.
 * Keeps the existing frontend operational during incremental migration.
 */
export async function mountLegacyRoutes(app: Express, options: LegacyMountOptions = {}): Promise<void> {
  if (!env.LEGACY_SQLITE_ENABLED) {
    logger.info("Legacy SQLite routes disabled");
    return;
  }

  require("../../../server/db/database.js");

  const { authenticateHybrid } = await import("../middleware/authenticate.js");
  const skip = new Set(options.skipModules ?? []);

  const clientRoutes = require("../../../server/routes/clients.js").default as Router;
  const productRoutes = require("../../../server/routes/products.js").default as Router;
  const documentRoutes = require("../../../server/routes/documents.js").default as Router;
  const aiRoutes = require("../../../server/routes/ai.js").default as Router;
  const dashboardRoutes = require("../../../server/routes/dashboard.js").default as Router;
  const analyticsRoutes = require("../../../server/routes/analytics.js").default as Router;
  const settingsRoutes = require("../../../server/routes/settings.js").default as Router;
  const searchRoutes = require("../../../server/routes/search.js").default as Router;
  const notificationRoutes = require("../../../server/routes/notifications.js").default as Router;
  const userRoutes = require("../../../server/routes/users.js").default as Router;

  if (!skip.has("ai")) app.use("/api/ai", aiLimiter);

  app.use("/api", authenticateHybrid);

  if (!skip.has("clients")) app.use("/api/clients", clientRoutes);
  if (!skip.has("products")) app.use("/api/products", productRoutes);
  if (!skip.has("documents")) app.use("/api/documents", documentRoutes);
  if (!skip.has("ai")) app.use("/api/ai", aiRoutes);
  if (!skip.has("dashboard")) app.use("/api/dashboard", dashboardRoutes);
  if (!skip.has("analytics")) app.use("/api/analytics", analyticsRoutes);
  if (!skip.has("settings")) app.use("/api/settings", settingsRoutes);
  if (!skip.has("search")) app.use("/api/search", searchRoutes);
  if (!skip.has("notifications")) app.use("/api/notifications", notificationRoutes);
  if (!skip.has("users")) app.use("/api/users", userRoutes);

  const skipped = options.skipModules?.length ? ` (skipped: ${options.skipModules.join(", ")})` : "";
  logger.info(`Legacy SQLite routes mounted at /api/*${skipped}`);
}
