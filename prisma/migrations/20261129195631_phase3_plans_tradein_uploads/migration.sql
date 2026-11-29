-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "priceValidUntil" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "TradeInRequest" ADD COLUMN     "indicativePrice" INTEGER,
ADD COLUMN     "number" TEXT,
ADD COLUMN     "offerPrice" INTEGER,
ADD COLUMN     "serialEntered" TEXT,
ADD COLUMN     "settlement" TEXT NOT NULL DEFAULT 'store_credit',
ADD COLUMN     "state" TEXT NOT NULL DEFAULT 'booked';

-- CreateTable
CREATE TABLE "SavingsPlan" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "erpPlanId" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SavingsPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Upload" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "bytes" BYTEA NOT NULL,
    "size" INTEGER NOT NULL,
    "purpose" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Upload_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SavingsPlan_erpPlanId_key" ON "SavingsPlan"("erpPlanId");

-- CreateIndex
CREATE UNIQUE INDEX "SavingsPlan_number_key" ON "SavingsPlan"("number");

-- CreateIndex
CREATE INDEX "SavingsPlan_customerId_idx" ON "SavingsPlan"("customerId");

-- CreateIndex
CREATE INDEX "Upload_customerId_createdAt_idx" ON "Upload"("customerId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "TradeInRequest_number_key" ON "TradeInRequest"("number");

-- AddForeignKey
ALTER TABLE "SavingsPlan" ADD CONSTRAINT "SavingsPlan_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Upload" ADD CONSTRAINT "Upload_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

