import { Router } from "express";
import { db } from "../db/database.js";
import { asyncHandler } from "../middleware/errorHandler.js";

const router = Router();

const LINK_ROUTES = {
  DEV: "/quotes",
  BC: "/orders",
  BL: "/delivery-notes",
  FAC: "/invoices",
};

function deriveNotificationLink(title, message) {
  const match = message?.match(/\b(DEV|BC|BL|FAC)-\d{4}-\d+\b/);
  if (match) return LINK_ROUTES[match[1]] ?? null;
  if (title === "Bienvenue") return "/";
  if (title === "Document généré" || title === "Génération IA") return "/ai-history";
  return null;
}

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const rows = db
      .prepare("SELECT * FROM notifications WHERE user_id = ? OR user_id IS NULL ORDER BY created_at DESC LIMIT 20")
      .all(req.user.id);

    res.json(
      rows.map((r) => ({
        id: r.id,
        title: r.title,
        message: r.message,
        read: Boolean(r.read),
        createdAt: r.created_at,
        link: r.link ?? deriveNotificationLink(r.title, r.message),
      })),
    );
  }),
);

router.patch(
  "/:id/read",
  asyncHandler(async (req, res) => {
    const result = db
      .prepare("UPDATE notifications SET read = 1 WHERE id = ? AND (user_id = ? OR user_id IS NULL)")
      .run(req.params.id, req.user.id);
    if (result.changes === 0) {
      return res.status(404).json({ error: "Notification introuvable" });
    }
    res.json({ ok: true });
  }),
);

router.patch(
  "/read-all",
  asyncHandler(async (req, res) => {
    db.prepare("UPDATE notifications SET read = 1 WHERE user_id = ? OR user_id IS NULL").run(req.user.id);
    res.json({ ok: true });
  }),
);

export default router;
