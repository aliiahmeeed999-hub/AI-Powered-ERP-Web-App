import { z } from "zod";

export const createClientSchema = z.object({
  name: z.string().min(1, "Nom requis"),
  company: z.string().min(1, "Entreprise requise"),
  phone: z.string().optional().nullable(),
  email: z.string().email().optional().nullable().or(z.literal("")),
  ice: z.string().optional().nullable(),
  city: z.string().optional().nullable(),
  address: z.string().optional().nullable(),
  status: z.string().optional(),
});

export const updateClientSchema = createClientSchema.partial().refine(
  (data) => Object.keys(data).length > 0,
  { message: "Aucune donnée à mettre à jour" },
);

export const clientSearchSchema = z.object({
  search: z.string().optional(),
});

export type CreateClientDto = z.infer<typeof createClientSchema>;
export type UpdateClientDto = z.infer<typeof updateClientSchema>;
