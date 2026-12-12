-- Deed Business: a company can ask for VAT invoices; its requests then carry 16% VAT.
ALTER TABLE "Organisation" ADD COLUMN "vatInvoices" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "PurchaseRequest" ADD COLUMN "vatAmount" INTEGER NOT NULL DEFAULT 0;
