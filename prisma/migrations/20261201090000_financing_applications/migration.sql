-- CreateTable
CREATE TABLE "FinancingApplication" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "erpApplicationId" TEXT NOT NULL,
    "partnerName" TEXT NOT NULL,
    "depositPaymentRef" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FinancingApplication_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "FinancingApplication_orderId_key" ON "FinancingApplication"("orderId");

-- CreateIndex
CREATE UNIQUE INDEX "FinancingApplication_erpApplicationId_key" ON "FinancingApplication"("erpApplicationId");

-- CreateIndex
CREATE UNIQUE INDEX "FinancingApplication_depositPaymentRef_key" ON "FinancingApplication"("depositPaymentRef");

-- CreateIndex
CREATE INDEX "FinancingApplication_customerId_idx" ON "FinancingApplication"("customerId");

-- AddForeignKey
ALTER TABLE "FinancingApplication" ADD CONSTRAINT "FinancingApplication_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FinancingApplication" ADD CONSTRAINT "FinancingApplication_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

