-- AlterTable orders
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "amount_ht" DOUBLE PRECISION NOT NULL DEFAULT 0;
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "line_items" JSONB;

-- CreateTable business_documents
CREATE TABLE IF NOT EXISTS "business_documents" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "client_id" TEXT,
    "type" TEXT NOT NULL,
    "client" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "amount" TEXT,
    "amount_ht" DOUBLE PRECISION,
    "amount_ttc" DOUBLE PRECISION,
    "status" TEXT NOT NULL DEFAULT 'Brouillon',
    "service" TEXT,
    "line_items" JSONB,
    "content" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "business_documents_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "business_documents_organization_id_type_idx" ON "business_documents"("organization_id", "type");

ALTER TABLE "business_documents" ADD CONSTRAINT "business_documents_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "business_documents" ADD CONSTRAINT "business_documents_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- CreateTable email_delivery_logs
CREATE TABLE IF NOT EXISTS "email_delivery_logs" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "user_id" TEXT,
    "document_type" TEXT NOT NULL,
    "document_id" TEXT NOT NULL,
    "recipient" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "error" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "email_delivery_logs_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "email_delivery_logs_organization_id_created_at_idx" ON "email_delivery_logs"("organization_id", "created_at");

ALTER TABLE "email_delivery_logs" ADD CONSTRAINT "email_delivery_logs_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "email_delivery_logs" ADD CONSTRAINT "email_delivery_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
