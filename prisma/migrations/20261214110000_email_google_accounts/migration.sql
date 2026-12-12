ALTER TABLE "Customer" ALTER COLUMN "phone" DROP NOT NULL,
ADD COLUMN "googleSub" TEXT;

CREATE UNIQUE INDEX "Customer_googleSub_key" ON "Customer"("googleSub");
