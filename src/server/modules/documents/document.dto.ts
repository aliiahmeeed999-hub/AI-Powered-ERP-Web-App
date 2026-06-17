import { z } from "zod";

export const createDocumentSchema = z.object({
  clientId: z.string().uuid("Client invalide"),
  service: z.string().min(1, "Service requis"),
  amountHT: z.coerce.number().min(0, "Montant invalide"),
});

export type CreateDocumentDto = z.infer<typeof createDocumentSchema>;
