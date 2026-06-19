-- Add VAT rate and HT amount to invoices
ALTER TABLE "invoices" ADD COLUMN "amount_ht" DOUBLE PRECISION;
ALTER TABLE "invoices" ADD COLUMN "vat_rate" DOUBLE PRECISION NOT NULL DEFAULT 0.2;

-- Backfill HT from TTC for existing rows (assumes 20% VAT)
UPDATE "invoices"
SET "amount_ht" = ROUND(("total" / 1.2)::numeric, 2)
WHERE "amount_ht" IS NULL AND "total" > 0;
