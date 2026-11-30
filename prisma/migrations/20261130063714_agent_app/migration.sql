-- AlterTable
ALTER TABLE "Cart" ADD COLUMN     "agentLinkId" TEXT;

-- CreateTable
CREATE TABLE "AgentPaymentLink" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "pointId" TEXT NOT NULL,
    "customerPhone" TEXT NOT NULL,
    "lines" JSONB NOT NULL,
    "total" INTEGER NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "openedAt" TIMESTAMP(3),
    "orderNumber" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AgentPaymentLink_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgentLead" (
    "id" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "detail" TEXT NOT NULL,
    "customerName" TEXT NOT NULL,
    "customerPhone" TEXT NOT NULL,
    "reference" TEXT,
    "status" TEXT NOT NULL DEFAULT 'new',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AgentLead_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgentCourseProgress" (
    "id" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "score" INTEGER NOT NULL,
    "completedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AgentCourseProgress_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AgentPaymentLink_tokenHash_key" ON "AgentPaymentLink"("tokenHash");

-- CreateIndex
CREATE INDEX "AgentPaymentLink_agentId_createdAt_idx" ON "AgentPaymentLink"("agentId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "AgentLead_reference_key" ON "AgentLead"("reference");

-- CreateIndex
CREATE INDEX "AgentLead_agentId_createdAt_idx" ON "AgentLead"("agentId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "AgentCourseProgress_agentId_courseId_key" ON "AgentCourseProgress"("agentId", "courseId");

