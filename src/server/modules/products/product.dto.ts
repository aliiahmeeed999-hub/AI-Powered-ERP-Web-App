import { z } from "zod";

export const createProductSchema = z.object({
  name: z.string().min(1, "Nom requis"),
  category: z.string().min(1, "Catégorie requise"),
  price: z.coerce.number().min(0, "Prix invalide"),
  stock: z.string().optional(),
  status: z.string().optional(),
});

export const updateProductSchema = createProductSchema.partial().refine(
  (data) => Object.keys(data).length > 0,
  { message: "Aucune donnée à mettre à jour" },
);

export const productSearchSchema = z.object({
  search: z.string().optional(),
});

export type CreateProductDto = z.infer<typeof createProductSchema>;
export type UpdateProductDto = z.infer<typeof updateProductSchema>;
