import { Router } from "express";
import bcrypt from "bcryptjs";
import { randomUUID } from "crypto";
import { db, nowIso } from "../db/database.js";
import { signToken } from "../lib/auth.js";
import { asyncHandler } from "../middleware/errorHandler.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

router.post(
  "/register",
  asyncHandler(async (req, res) => {
    const { email, password, name } = req.body;
    if (!email?.trim() || !password || !name?.trim()) {
      return res.status(400).json({ error: "Email, mot de passe et nom requis" });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: "Le mot de passe doit contenir au moins 8 caractères" });
    }

    const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(email.trim().toLowerCase());
    if (existing) {
      return res.status(409).json({ error: "Cet email est déjà utilisé" });
    }

    const user = {
      id: randomUUID(),
      email: email.trim().toLowerCase(),
      password_hash: bcrypt.hashSync(password, 10),
      name: name.trim(),
      role: "user",
      created_at: nowIso(),
    };

    db.prepare(
      "INSERT INTO users (id, email, password_hash, name, role, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    ).run(user.id, user.email, user.password_hash, user.name, user.role, user.created_at);

    const token = signToken(user);
    res.status(201).json({
      token,
      user: { id: user.id, email: user.email, name: user.name, role: user.role },
    });
  }),
);

router.post(
  "/login",
  asyncHandler(async (req, res) => {
    const { email, password } = req.body;
    if (!email?.trim() || !password) {
      return res.status(400).json({ error: "Email et mot de passe requis" });
    }

    const user = db.prepare("SELECT * FROM users WHERE email = ?").get(email.trim().toLowerCase());
    if (!user || !bcrypt.compareSync(password, user.password_hash)) {
      return res.status(401).json({ error: "Identifiants invalides" });
    }

    const token = signToken(user);
    res.json({
      token,
      user: { id: user.id, email: user.email, name: user.name, role: user.role },
    });
  }),
);

router.get(
  "/me",
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = db.prepare("SELECT id, email, name, role, created_at FROM users WHERE id = ?").get(req.user.id);
    if (!user) return res.status(404).json({ error: "Utilisateur introuvable" });
    res.json(user);
  }),
);

router.patch(
  "/me",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { name, currentPassword, newPassword } = req.body;
    const user = db.prepare("SELECT * FROM users WHERE id = ?").get(req.user.id);
    if (!user) return res.status(404).json({ error: "Utilisateur introuvable" });

    if (name !== undefined) {
      if (!name?.trim()) {
        return res.status(400).json({ error: "Le nom est requis" });
      }
      db.prepare("UPDATE users SET name = ? WHERE id = ?").run(name.trim(), user.id);
    }

    if (newPassword) {
      if (!currentPassword) {
        return res.status(400).json({ error: "Mot de passe actuel requis" });
      }
      if (!bcrypt.compareSync(currentPassword, user.password_hash)) {
        return res.status(401).json({ error: "Mot de passe actuel incorrect" });
      }
      if (newPassword.length < 8) {
        return res.status(400).json({ error: "Le nouveau mot de passe doit contenir au moins 8 caractères" });
      }
      db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(
        bcrypt.hashSync(newPassword, 10),
        user.id,
      );
    }

    const updated = db
      .prepare("SELECT id, email, name, role, created_at FROM users WHERE id = ?")
      .get(user.id);
    res.json(updated);
  }),
);

export default router;
