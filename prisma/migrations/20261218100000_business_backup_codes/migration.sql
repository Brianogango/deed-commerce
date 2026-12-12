-- Authenticator backup codes for Deed Business users (hashes only).
ALTER TABLE "BusinessUser" ADD COLUMN "backupCodes" TEXT[] DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "BusinessUser" ADD COLUMN "backupCodesAt" TIMESTAMP(3);
