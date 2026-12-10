-- Business accounts: SMS-confirmed sign-up, password resets, ERP review outcome, upfront orders.
ALTER TYPE "OtpPurpose" ADD VALUE 'BUSINESS_SIGN_UP';
ALTER TYPE "OtpPurpose" ADD VALUE 'BUSINESS_PASSWORD_RESET';

ALTER TABLE "Organisation" ADD COLUMN "declineReason" TEXT,
ADD COLUMN "statusCheckedAt" TIMESTAMP(3),
ADD COLUMN "address" TEXT;
CREATE INDEX "Organisation_kraPin_idx" ON "Organisation"("kraPin");

ALTER TABLE "PurchaseRequest" ADD COLUMN "paymentMethod" TEXT NOT NULL DEFAULT 'company_credit';

CREATE TABLE "BusinessPasswordReset" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "createdById" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "BusinessPasswordReset_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "BusinessPasswordReset_tokenHash_key" ON "BusinessPasswordReset"("tokenHash");
ALTER TABLE "BusinessPasswordReset" ADD CONSTRAINT "BusinessPasswordReset_userId_fkey" FOREIGN KEY ("userId") REFERENCES "BusinessUser"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "BusinessSignup" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "details" JSONB NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "BusinessSignup_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "BusinessSignup_tokenHash_key" ON "BusinessSignup"("tokenHash");
