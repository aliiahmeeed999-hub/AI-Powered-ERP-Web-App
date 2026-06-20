-- CreateTable
CREATE TABLE "ai_conversations" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "messages" JSONB NOT NULL DEFAULT '[]',
    "draft_extraction" JSONB,
    "missing_fields" JSONB,
    "validation_errors" JSONB,
    "selected_client_id" TEXT,
    "selected_client_ids" JSONB,
    "selected_product_ids" JSONB,
    "client_matches" JSONB,
    "product_matches" JSONB,
    "pending_disambiguation" JSONB,
    "step" TEXT NOT NULL DEFAULT 'active',
    "status" TEXT NOT NULL DEFAULT 'active',
    "source_type" TEXT,
    "source_file_name" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ai_conversations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ai_conversations_organization_id_updated_at_idx" ON "ai_conversations"("organization_id", "updated_at");

-- CreateIndex
CREATE UNIQUE INDEX "ai_conversations_organization_id_user_id_key" ON "ai_conversations"("organization_id", "user_id");

-- AddForeignKey
ALTER TABLE "ai_conversations" ADD CONSTRAINT "ai_conversations_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_conversations" ADD CONSTRAINT "ai_conversations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
