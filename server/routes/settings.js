import { Router } from "express";
import { db } from "../db/database.js";
import { asyncHandler } from "../middleware/errorHandler.js";

const router = Router();

router.get(
  "/",
  asyncHandler(async (_req, res) => {
    const rows = db.prepare("SELECT key, value FROM settings").all();
    const settings = Object.fromEntries(rows.map((r) => [r.key, r.value]));
    res.json(settings);
  }),
);

router.patch(
  "/",
  asyncHandler(async (req, res) => {
    const entries = Object.entries(req.body);
    if (entries.length === 0) {
      return res.status(400).json({ error: "Aucun paramètre fourni" });
    }

    const stmt = db.prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = ?");
    const tx = db.transaction(() => {
      for (const [key, value] of entries) {
        const strValue = String(value);
        stmt.run(key, strValue, strValue);
      }
    });
    tx();

    const rows = db.prepare("SELECT key, value FROM settings").all();
    res.json(Object.fromEntries(rows.map((r) => [r.key, r.value])));
  }),
);

export default router;
