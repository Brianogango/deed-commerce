-- DropIndex
DROP INDEX "Review_erpProductId_status_idx";

-- DropIndex
DROP INDEX "Review_orderId_erpProductId_key";

-- AlterTable
ALTER TABLE "Review" ADD COLUMN     "displayName" TEXT NOT NULL,
ADD COLUMN     "orderItemId" TEXT NOT NULL,
ADD COLUMN     "productName" TEXT NOT NULL,
ADD COLUMN     "rejectReason" TEXT,
ADD COLUMN     "reviewKey" TEXT NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "Review_orderItemId_key" ON "Review"("orderItemId");

-- CreateIndex
CREATE INDEX "Review_reviewKey_status_idx" ON "Review"("reviewKey", "status");

-- CreateIndex
CREATE INDEX "Review_status_createdAt_idx" ON "Review"("status", "createdAt");

-- AddForeignKey
ALTER TABLE "Review" ADD CONSTRAINT "Review_orderItemId_fkey" FOREIGN KEY ("orderItemId") REFERENCES "OrderItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

