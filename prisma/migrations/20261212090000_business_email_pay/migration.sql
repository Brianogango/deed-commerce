-- Documents by email, and M-Pesa prompts for invoices sent from Statements.
ALTER TABLE "Organisation" ADD COLUMN "docEmails" TEXT[] DEFAULT ARRAY[]::TEXT[];

CREATE TABLE "BusinessInvoicePayment" (
    "ref" TEXT NOT NULL,
    "organisationId" TEXT NOT NULL,
    "invoiceNumber" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "BusinessInvoicePayment_pkey" PRIMARY KEY ("ref")
);
CREATE INDEX "BusinessInvoicePayment_organisationId_idx" ON "BusinessInvoicePayment"("organisationId");
