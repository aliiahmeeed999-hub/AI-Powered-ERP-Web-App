import { z } from "zod";

export const updateSettingsSchema = z.record(z.union([z.string(), z.number(), z.boolean()])).refine(
  (data) => Object.keys(data).length > 0,
  { message: "Aucun paramètre fourni" },
);

export type UpdateSettingsDto = z.infer<typeof updateSettingsSchema>;
