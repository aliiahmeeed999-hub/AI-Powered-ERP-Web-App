import { Router } from "express";
import { randomUUID } from "crypto";
import { db, mapProduct, nowIso } from "../db/database.js";
import { asyncHandler } from "../middleware/errorHandler.js";

const router = Router();

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const search = req.query.search?.trim();
    let sql = "SELECT * FROM products";
    const params = [];

    if (search) {
      sql += " WHERE name LIKE ? OR category LIKE ?";
      const q = `%${search}%`;
      params.push(q, q);
    }
    sql += " ORDER BY name ASC";

    const products = db.prepare(sql).all(...params).map(mapProduct);
    const categories = [...new Set(products.map((p) => p.category))];
    const stockValue = products.reduce((sum, p) => {
      const stock = p.stock === "Illimité" ? 0 : parseInt(p.stock, 10) || 0;
      return sum + stock * p.priceValue;
    }, 0);

    res.json({
      products,
      stats: {
        total: products.length,
        categories: categories.length,
        stockValue: `${stockValue.toLocaleString("fr-FR")} MAD`,
      },
    });
  }),
);

router.post(
  "/",
  asyncHandler(async (req, res) => {
    const { name, category, price, stock, status } = req.body;
    if (!name?.trim() || !category?.trim() || price == null) {
      return res.status(400).json({ error: "Nom, catégorie et prix requis" });
    }

    const id = randomUUID();
    db.prepare(
      "INSERT INTO products (id, name, category, price, stock, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    ).run(id, name.trim(), category.trim(), Number(price), stock ?? "Illimité", status ?? "Actif", nowIso());

    res.status(201).json(mapProduct(db.prepare("SELECT * FROM products WHERE id = ?").get(id)));
  }),
);

router.patch(
  "/:id",
  asyncHandler(async (req, res) => {
    const existing = db.prepare("SELECT * FROM products WHERE id = ?").get(req.params.id);
    if (!existing) return res.status(404).json({ error: "Produit introuvable" });

    const fields = ["name", "category", "price", "stock", "status"];
    const updates = [];
    const values = [];

    for (const field of fields) {
      if (req.body[field] !== undefined) {
        updates.push(`${field} = ?`);
        values.push(field === "price" ? Number(req.body[field]) : req.body[field]);
      }
    }

    if (updates.length === 0) {
      return res.status(400).json({ error: "Aucune donnée à mettre à jour" });
    }

    values.push(req.params.id);
    db.prepare(`UPDATE products SET ${updates.join(", ")} WHERE id = ?`).run(...values);
    res.json(mapProduct(db.prepare("SELECT * FROM products WHERE id = ?").get(req.params.id)));
  }),
);

router.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    const result = db.prepare("DELETE FROM products WHERE id = ?").run(req.params.id);
    if (result.changes === 0) return res.status(404).json({ error: "Produit introuvable" });
    res.json({ ok: true });
  }),
);

export default router;
