-- AlterTable
ALTER TABLE "products" ADD COLUMN "description" TEXT;

-- AlterTable
ALTER TABLE "delivery_notes" ADD COLUMN "line_items" JSONB;
