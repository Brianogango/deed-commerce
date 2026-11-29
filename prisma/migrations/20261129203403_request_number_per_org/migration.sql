-- DropIndex
DROP INDEX "PurchaseRequest_number_key";

-- CreateIndex
CREATE UNIQUE INDEX "PurchaseRequest_organisationId_number_key" ON "PurchaseRequest"("organisationId", "number");

