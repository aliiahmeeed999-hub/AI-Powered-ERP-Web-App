import { z } from "zod";

export const createUserSchema = z.object({
  email: z.string().email("Email invalide"),
  password: z.string().min(8, "Le mot de passe doit contenir au moins 8 caractères"),
  name: z.string().min(1, "Nom requis"),
  role: z.enum(["admin", "user"]).optional(),
});

export type CreateUserDto = z.infer<typeof createUserSchema>;
