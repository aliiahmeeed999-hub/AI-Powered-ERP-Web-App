import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import "./db/database.js";
import { requireAuth } from "./middleware/auth.js";
import { errorHandler } from "./middleware/errorHandler.js";
import authRoutes from "./routes/auth.js";
import clientRoutes from "./routes/clients.js";
import productRoutes from "./routes/products.js";
import documentRoutes from "./routes/documents.js";
import aiRoutes from "./routes/ai.js";
import dashboardRoutes from "./routes/dashboard.js";
import analyticsRoutes from "./routes/analytics.js";
import settingsRoutes from "./routes/settings.js";
import searchRoutes from "./routes/search.js";
import notificationRoutes from "./routes/notifications.js";
import userRoutes from "./routes/users.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 3001;
const distPath = path.join(__dirname, "..", "dist");
const serveFrontend = process.env.NODE_ENV === "production" || fs.existsSync(distPath);

app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({ origin: serveFrontend ? false : true }));
app.use(express.json({ limit: "1mb" }));

const apiLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 500 });
const aiLimiter = rateLimit({ windowMs: 60 * 1000, max: 20 });

app.use("/api", apiLimiter);

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    openai: Boolean(process.env.OPENAI_API_KEY),
    database: "sqlite",
  });
});

app.use("/api/auth", authRoutes);

app.use("/api", requireAuth);
app.use("/api/clients", clientRoutes);
app.use("/api/products", productRoutes);
app.use("/api/documents", documentRoutes);
app.use("/api/ai", aiLimiter, aiRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/analytics", analyticsRoutes);
app.use("/api/settings", settingsRoutes);
app.use("/api/search", searchRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/users", userRoutes);

if (serveFrontend) {
  app.use(express.static(distPath));
  app.get(/^\/(?!api).*/, (_req, res) => {
    res.sendFile(path.join(distPath, "index.html"));
  });
}

app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`API server running on http://localhost:${PORT}`);
  if (!process.env.OPENAI_API_KEY) {
    console.error("OPENAI_API_KEY is required for AI features");
  }
});
