-- CreateEnum
CREATE TYPE "FunnelStage" AS ENUM ('PENDING', 'STAGE_1_EMAILED', 'STAGE_2_EMAILED', 'CONVERTED');

-- CreateTable
CREATE TABLE "signups" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "signup_timestamp" TIMESTAMP(3) NOT NULL,
    "comments_field" TEXT,
    "is_paid" BOOLEAN NOT NULL DEFAULT false,
    "payment_date" TIMESTAMP(3),
    "payment_provider_id" TEXT,
    "funnel_stage" "FunnelStage" NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "signups_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "signups_email_idx" ON "signups"("email");

-- CreateIndex
CREATE INDEX "signups_is_paid_funnel_stage_idx" ON "signups"("is_paid", "funnel_stage");

