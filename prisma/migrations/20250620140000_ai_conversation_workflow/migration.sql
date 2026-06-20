-- AlterTable
ALTER TABLE "ai_conversations" ADD COLUMN "workflow_state" TEXT NOT NULL DEFAULT 'idle';
ALTER TABLE "ai_conversations" ADD COLUMN "current_intent" TEXT;
