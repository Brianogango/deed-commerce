-- The ERP contact is now set at sign-up. Two store accounts can be the same ERP contact
-- (one opened with a phone, one with an email), so the id is indexed but no longer unique.
DROP INDEX IF EXISTS "Customer_erpContactId_key";
CREATE INDEX "Customer_erpContactId_idx" ON "Customer"("erpContactId");
