import { z } from "zod";

// z.null() must come first: z.coerce.number() happily coerces null -> 0, which would
// silently swallow "no price on file" instead of preserving it.
const priceSchema = z.union([z.null(), z.coerce.number().min(0, "Prix invalide")]);

export const createProductSchema = z.object({
  code: z.string().trim().min(1).optional().nullable(),
  name: z.string().min(1, "Nom requis"),
  description: z.string().optional(),
  category: z.string().min(1, "Catégorie requise"),
  price: priceSchema.optional(),
});

export const updateProductSchema = createProductSchema.partial().refine(
  (data) => Object.keys(data).length > 0,
  { message: "Aucune donnée à mettre à jour" },
);

export const productSearchSchema = z.object({
  search: z.string().optional(),
});

export const importPreviewSchema = z.object({
  rows: z
    .array(
      z.object({
        code: z.string().trim().min(1, "Code requis"),
        name: z.string().trim().min(1, "Nom requis"),
        price: priceSchema.optional(),
      }),
    )
    .min(1, "Au moins une ligne requise"),
});

export const importApplySchema = z.object({
  assignments: z
    .array(
      z.object({
        code: z.string().trim().min(1),
        productId: z.string().uuid(),
      }),
    )
    .default([]),
  creates: z
    .array(
      z.object({
        code: z.string().trim().min(1),
        name: z.string().trim().min(1),
        category: z.string().trim().min(1, "Catégorie requise"),
        price: priceSchema.optional(),
      }),
    )
    .default([]),
});

export type CreateProductDto = z.infer<typeof createProductSchema>;
export type UpdateProductDto = z.infer<typeof updateProductSchema>;
export type ImportPreviewDto = z.infer<typeof importPreviewSchema>;
export type ImportApplyDto = z.infer<typeof importApplySchema>;
