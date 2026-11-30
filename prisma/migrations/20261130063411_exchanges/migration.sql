-- CreateTable
CREATE TABLE "ExchangeRequest" (
    "id" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "erpExchangeId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "orderItemId" TEXT NOT NULL,
    "oldName" TEXT NOT NULL,
    "credit" INTEGER NOT NULL,
    "newProductId" TEXT NOT NULL,
    "newUnitId" TEXT,
    "newName" TEXT NOT NULL,
    "newPrice" INTEGER NOT NULL,
    "newWarrantyMonths" INTEGER NOT NULL,
    "newWarrantyBy" TEXT NOT NULL,
    "difference" INTEGER NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'requested',
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExchangeRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ExchangeRequest_number_key" ON "ExchangeRequest"("number");

-- CreateIndex
CREATE UNIQUE INDEX "ExchangeRequest_erpExchangeId_key" ON "ExchangeRequest"("erpExchangeId");

-- CreateIndex
CREATE INDEX "ExchangeRequest_customerId_createdAt_idx" ON "ExchangeRequest"("customerId", "createdAt");

-- CreateIndex
CREATE INDEX "ExchangeRequest_orderItemId_idx" ON "ExchangeRequest"("orderItemId");

-- AddForeignKey
ALTER TABLE "ExchangeRequest" ADD CONSTRAINT "ExchangeRequest_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExchangeRequest" ADD CONSTRAINT "ExchangeRequest_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

