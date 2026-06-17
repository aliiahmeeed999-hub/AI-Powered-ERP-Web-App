import { Router } from "express";
import bcrypt from "bcryptjs";
import { randomUUID } from "crypto";
import { db, nowIso } from "../db/database.js";
import { asyncHandler } from "../middleware/errorHandler.js";
import { requireAdmin } from "../middleware/auth.js";

const router = Router();

const ROLE_PERMISSIONS = {
  admin: {
    role: "Administrateur",
    permissions: ["Accès total", "Gestion utilisateurs", "Configuration système", "Facturation"],
  },
  user: {
    role: "Utilisateur",
    permissions: ["Créer devis", "Gérer clients", "Voir documents", "Utiliser IA"],
  },
};

router.get(
  "/",
  asyncHandler(async (_req, res) => {
    const users = db
      .prepare("SELECT id, email, name, role, created_at FROM users ORDER BY created_at ASC")
      .all()
      .map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        role: ROLE_PERMISSIONS[u.role]?.role ?? u.role,
        roleKey: u.role,
        status: "Actif",
      }));

    res.json({ users, roles: Object.values(ROLE_PERMISSIONS) });
  }),
);

router.post(
  "/",
  requireAdmin,
  asyncHandler(async (req, res) => {
    const { email, password, name, role } = req.body;
    if (!email?.trim() || !password || !name?.trim()) {
      return res.status(400).json({ error: "Email, mot de passe et nom requis" });
    }

    const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(email.trim().toLowerCase());
    if (existing) return res.status(409).json({ error: "Cet email est déjà utilisé" });

    const user = {
      id: randomUUID(),
      email: email.trim().toLowerCase(),
      password_hash: bcrypt.hashSync(password, 10),
      name: name.trim(),
      role: role === "admin" ? "admin" : "user",
      created_at: nowIso(),
    };

    db.prepare(
      "INSERT INTO users (id, email, password_hash, name, role, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    ).run(user.id, user.email, user.password_hash, user.name, user.role, user.created_at);

    res.status(201).json({
      id: user.id,
      name: user.name,
      email: user.email,
      role: ROLE_PERMISSIONS[user.role].role,
      roleKey: user.role,
      status: "Actif",
    });
  }),
);

export default router;
