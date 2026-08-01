-- Add product code (SKU) and allow products with no price on file yet
ALTER TABLE "products" ADD COLUMN "code" TEXT;
ALTER TABLE "products" ALTER COLUMN "price" DROP NOT NULL;

CREATE UNIQUE INDEX "products_organization_id_code_key" ON "products"("organization_id", "code");
