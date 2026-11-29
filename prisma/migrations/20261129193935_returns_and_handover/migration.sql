-- AlterTable
ALTER TABLE "ReturnRequest" ADD COLUMN     "creditNote" TEXT,
ADD COLUMN     "needsFinanceApproval" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "number" TEXT,
ADD COLUMN     "reason" TEXT NOT NULL DEFAULT 'unwanted';

-- CreateTable
CREATE TABLE "HandoverAttempt" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "agentPhone" TEXT NOT NULL,
    "success" BOOLEAN NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HandoverAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "HandoverAttempt_orderId_createdAt_idx" ON "HandoverAttempt"("orderId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ReturnRequest_number_key" ON "ReturnRequest"("number");

