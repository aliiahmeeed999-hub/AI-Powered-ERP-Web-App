import { createRequire } from "module";
import { fileURLToPath } from "url";
import http from "http";
import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import fs from "fs";
import path from "path";
import { env, isPostgresEnabled, isOpenAIConfigured, requireJwtSecrets, validateProductionEnv } from "./config/env.js";
import { probeOpenAI } from "./lib/ai/openaiHealth.js";
import { connectDatabase, disconnectDatabase } from "./lib/prisma.js";
import { logger } from "./lib/logger.js";
import { errorHandler } from "./middleware/errorHandler.js";
import postgresAuthRoutes from "./modules/auth/auth.routes.js";
import orgRoutes from "./modules/organizations/org.routes.js";
import clientRoutes from "./modules/clients/client.routes.js";
import productRoutes from "./modules/products/product.routes.js";
import documentRoutes from "./modules/documents/document.routes.js";
import settingsRoutes from "./modules/settings/settings.routes.js";
import notificationRoutes from "./modules/notifications/notification.routes.js";
import dashboardRoutes from "./modules/dashboard/dashboard.routes.js";
import analyticsRoutes from "./modules/analytics/analytics.routes.js";
import searchRoutes from "./modules/search/search.routes.js";
import usersRoutes from "./modules/users/users.routes.js";
import aiRoutes from "./modules/ai/ai.routes.js";
import { mountLegacyRoutes, type LegacyModule } from "./legacy/mountLegacy.js";
import { initSocketServer } from "./realtime/socketServer.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distPath = path.join(__dirname, "..", "..", "dist");
const serveFrontend = env.NODE_ENV === "production" || fs.existsSync(distPath);

const require = createRequire(fileURLToPath(import.meta.url));
const legacyAuthRoutes = require("../../server/routes/auth.js").default as import("express").Router;

const aiLimiter = rateLimit({ windowMs: 60 * 1000, max: 20 });

const POSTGRES_MODULES: LegacyModule[] = [
  "clients",
  "products",
  "documents",
  "settings",
  "notifications",
  "dashboard",
  "analytics",
  "search",
  "users",
  "ai",
];

async function bootstrap() {
  validateProductionEnv();
  const postgresConnected = isPostgresEnabled ? await connectDatabase() : false;

  const app = express();

  if (env.NODE_ENV === "production") {
    app.set("trust proxy", 1);
  }

  app.use(helmet({ contentSecurityPolicy: false }));
  app.use(cors({ origin: serveFrontend ? false : true }));
  app.use(express.json({ limit: "1mb" }));

  const apiLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 500 });
  app.use("/api", apiLimiter);

  const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: env.NODE_ENV === "production" ? 30 : 100 });
  if (postgresConnected) {
    app.use("/api/auth/login", authLimiter);
    app.use("/api/auth/register", authLimiter);
  }

  app.get("/api/health", async (_req, res) => {
    const openaiProbe = await probeOpenAI();
    res.json({
      ok: true,
      postgres: postgresConnected,
      legacySqlite: env.LEGACY_SQLITE_ENABLED,
      openai: openaiProbe.configured,
      openaiAvailable: openaiProbe.available,
      openaiError: openaiProbe.error ?? null,
      realtime: postgresConnected,
      version: "2.0.0-phase6",
    });
  });

  if (postgresConnected) {
    requireJwtSecrets();
    app.use("/api/auth", postgresAuthRoutes);
    app.use("/api/v1/auth", postgresAuthRoutes);
    app.use("/api/v1/organizations", orgRoutes);
    app.use("/api/clients", clientRoutes);
    app.use("/api/products", productRoutes);
    app.use("/api/documents", documentRoutes);
    app.use("/api/settings", settingsRoutes);
    app.use("/api/notifications", notificationRoutes);
    app.use("/api/dashboard", dashboardRoutes);
    app.use("/api/analytics", analyticsRoutes);
    app.use("/api/search", searchRoutes);
    app.use("/api/users", usersRoutes);
    app.use("/api/ai", aiLimiter);
    app.use("/api/ai", aiRoutes);
    logger.info("PostgreSQL routes mounted (auth, org, business modules, AI, dashboard, analytics)");
  } else if (isPostgresEnabled) {
    logger.error("DATABASE_URL set but PostgreSQL connection failed — falling back to legacy auth only");
    app.use("/api/auth", legacyAuthRoutes);
  } else {
    app.use("/api/auth", legacyAuthRoutes);
    logger.info("Legacy SQLite auth mounted (no DATABASE_URL)");
  }

  await mountLegacyRoutes(app, {
    skipModules: postgresConnected ? POSTGRES_MODULES : undefined,
  });

  if (serveFrontend) {
    app.use(express.static(distPath));
    app.get(/^\/(?!api).*/, (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.use(errorHandler);

  const httpServer = http.createServer(app);
  if (postgresConnected) {
    initSocketServer(httpServer);
  }

  httpServer.listen(env.PORT, () => {
    logger.info(`API server running on http://localhost:${env.PORT}`);
    logger.info({
      postgres: postgresConnected,
      legacySqlite: env.LEGACY_SQLITE_ENABLED,
      openai: isOpenAIConfigured,
      realtime: postgresConnected,
    }, "Runtime configuration");
    if (!isOpenAIConfigured) {
      logger.warn("OPENAI_API_KEY missing or empty in .env — AI uses local fallback");
    }
  });

  const server = httpServer;

  const shutdown = async () => {
    logger.info("Shutting down...");
    server.close();
    await disconnectDatabase();
    process.exit(0);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

bootstrap().catch((err) => {
  logger.error({ err }, "Failed to start server");
  process.exit(1);
});
