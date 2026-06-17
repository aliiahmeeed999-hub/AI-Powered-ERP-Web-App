import { Router } from "express";
import { randomUUID } from "crypto";
import { db, formatAmountMad, mapClient, nowIso } from "../db/database.js";
import { asyncHandler } from "../middleware/errorHandler.js";

const router = Router();

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const search = req.query.search?.trim();
    let sql = "SELECT * FROM clients";
    const params = [];

    if (search) {
      sql += " WHERE name LIKE ? OR company LIKE ? OR email LIKE ? OR city LIKE ?";
      const q = `%${search}%`;
      params.push(q, q, q, q);
    }
    sql += " ORDER BY company ASC";

    const clients = db.prepare(sql).all(...params).map(mapClient);
    const stats = {
      total: clients.length,
      active: clients.filter((c) => c.status === "Actif").length,
      averageRevenue: clients.length
        ? formatAmountMad(clients.reduce((s, c) => s + c.revenueValue, 0) / clients.length)
        : "0 MAD",
    };

    res.json({ clients, stats });
  }),
);

router.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const client = mapClient(db.prepare("SELECT * FROM clients WHERE id = ?").get(req.params.id));
    if (!client) return res.status(404).json({ error: "Client introuvable" });
    res.json(client);
  }),
);

router.post(
  "/",
  asyncHandler(async (req, res) => {
    const { name, company, phone, email, city, address, status } = req.body;
    if (!name?.trim() || !company?.trim()) {
      return res.status(400).json({ error: "Nom et entreprise requis" });
    }

    const id = randomUUID();
    db.prepare(
      "INSERT INTO clients (id, name, company, phone, email, city, address, status, revenue, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)",
    ).run(
      id,
      name.trim(),
      company.trim(),
      phone?.trim() ?? null,
      email?.trim() ?? null,
      city?.trim() ?? null,
      address?.trim() ?? null,
      status ?? "Actif",
      nowIso(),
    );

    res.status(201).json(mapClient(db.prepare("SELECT * FROM clients WHERE id = ?").get(id)));
  }),
);

router.patch(
  "/:id",
  asyncHandler(async (req, res) => {
    const existing = db.prepare("SELECT * FROM clients WHERE id = ?").get(req.params.id);
    if (!existing) return res.status(404).json({ error: "Client introuvable" });

    const fields = ["name", "company", "phone", "email", "city", "address", "status"];
    const updates = [];
    const values = [];

    for (const field of fields) {
      if (req.body[field] !== undefined) {
        updates.push(`${field} = ?`);
        values.push(req.body[field]);
      }
    }

    if (updates.length === 0) {
      return res.status(400).json({ error: "Aucune donnée à mettre à jour" });
    }

    values.push(req.params.id);
    db.prepare(`UPDATE clients SET ${updates.join(", ")} WHERE id = ?`).run(...values);
    res.json(mapClient(db.prepare("SELECT * FROM clients WHERE id = ?").get(req.params.id)));
  }),
);

router.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    const result = db.prepare("DELETE FROM clients WHERE id = ?").run(req.params.id);
    if (result.changes === 0) return res.status(404).json({ error: "Client introuvable" });
    res.json({ ok: true });
  }),
);

export default router;
