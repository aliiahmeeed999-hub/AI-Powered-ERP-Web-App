import { z } from "zod";

export const createUserSchema = z.object({
  email: z.string().email("Email invalide"),
  password: z.string().min(8, "Le mot de passe doit contenir au moins 8 caractères"),
  name: z.string().min(1, "Nom requis"),
  role: z.enum(["admin", "user"]).optional(),
});

export const updateUserSchema = z.object({
  name: z.string().min(1, "Nom requis").optional(),
  role: z.enum(["admin", "user", "viewer"]).optional(),
}).refine((data) => Object.keys(data).length > 0, { message: "Aucune donnée à mettre à jour" });

export type CreateUserDto = z.infer<typeof createUserSchema>;
export type UpdateUserDto = z.infer<typeof updateUserSchema>;
