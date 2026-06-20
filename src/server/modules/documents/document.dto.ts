import { z } from "zod";

export const lineItemSchema = z.object({
  description: z.string().min(1, "Description requise"),
  quantity: z.coerce.number().min(0.01, "Quantité invalide"),
  unitPrice: z.coerce.number().min(0, "Prix invalide"),
  discount: z.coerce.number().min(0).max(100).optional(),
  productId: z.string().uuid().optional(),
});

export const lineItemsSchema = z
  .array(lineItemSchema)
  .min(1, "Au moins une ligne est requise");

export const createDocumentSchema = z.object({
  clientId: z.string().uuid("Client invalide"),
  service: z.string().optional(),
  amountHT: z.coerce.number().min(0).optional(),
  lineItems: lineItemsSchema.optional(),
}).superRefine((data, ctx) => {
  if (!data.lineItems?.length && (!data.service?.trim() || data.amountHT == null)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Ajoutez au moins une ligne ou renseignez service et montant HT",
      path: ["lineItems"],
    });
  }
});

export const updateLineItemsSchema = z.object({
  lineItems: lineItemsSchema,
});

export const updateStatusSchema = z.object({
  status: z.string().min(1, "Statut requis"),
});

export const updateOrderSchema = z.object({
  status: z.string().optional(),
  deliveryStatus: z.string().optional(),
});

const documentNumberSchema = z.string().trim().min(1, "Numéro requis").max(40);

const updateDocumentBaseSchema = z.object({
  newId: documentNumberSchema.optional(),
  date: z.string().trim().min(1, "Date requise").optional(),
  clientId: z.string().uuid("Client invalide").optional(),
  client: z.string().trim().min(1, "Client requis").optional(),
  clientIce: z.string().trim().optional(),
  service: z.string().trim().optional(),
});

export const updateQuoteSchema = updateDocumentBaseSchema
  .extend({
    status: z.string().trim().min(1).optional(),
    amountHT: z.coerce.number().min(0).optional(),
    amountTTC: z.coerce.number().min(0).optional(),
  })
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: "Aucune donnée à mettre à jour",
  });

export const updateInvoiceSchema = updateDocumentBaseSchema
  .extend({
    status: z.string().trim().min(1).optional(),
    dueDate: z.string().trim().min(1).optional(),
    vatRate: z.coerce.number().min(0).max(1).optional(),
    amountHT: z.coerce.number().min(0).optional(),
    amountTTC: z.coerce.number().min(0).optional(),
  })
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: "Aucune donnée à mettre à jour",
  });

export const updateDeliveryNoteSchema = updateDocumentBaseSchema
  .extend({
    status: z.string().trim().min(1).optional(),
    driver: z.string().trim().optional(),
    address: z.string().trim().optional(),
  })
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: "Aucune donnée à mettre à jour",
  });

export const createBusinessDocumentSchema = z.object({
  clientId: z.string().uuid().optional(),
  service: z.string().optional(),
  content: z.string().optional(),
  lineItems: lineItemsSchema.optional(),
  amountHT: z.coerce.number().min(0).optional(),
});

export type LineItemDto = z.infer<typeof lineItemSchema>;
export type CreateDocumentDto = z.infer<typeof createDocumentSchema>;
export type UpdateLineItemsDto = z.infer<typeof updateLineItemsSchema>;
export type CreateBusinessDocumentDto = z.infer<typeof createBusinessDocumentSchema>;
export type UpdateQuoteDto = z.infer<typeof updateQuoteSchema>;
export type UpdateInvoiceDto = z.infer<typeof updateInvoiceSchema>;
export type UpdateDeliveryNoteDto = z.infer<typeof updateDeliveryNoteSchema>;
