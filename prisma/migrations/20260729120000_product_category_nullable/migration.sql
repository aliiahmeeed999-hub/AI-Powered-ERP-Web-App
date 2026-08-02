-- Allow products with no category assigned yet
ALTER TABLE "products" ALTER COLUMN "category" DROP NOT NULL;
