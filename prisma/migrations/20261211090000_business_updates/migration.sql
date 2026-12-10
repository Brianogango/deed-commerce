-- Accepting quotations, who asked for one, and who has each device.
ALTER TABLE "PurchaseRequest" ADD COLUMN "quotationNumber" TEXT;

CREATE TABLE "BusinessRfq" (
    "id" TEXT NOT NULL,
    "organisationId" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "requesterId" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "BusinessRfq_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "BusinessRfq_organisationId_number_key" ON "BusinessRfq"("organisationId", "number");

CREATE TABLE "BusinessDeviceAssignment" (
    "organisationId" TEXT NOT NULL,
    "serialRef" TEXT NOT NULL,
    "userName" TEXT NOT NULL,
    "updatedById" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "BusinessDeviceAssignment_pkey" PRIMARY KEY ("organisationId","serialRef")
);
