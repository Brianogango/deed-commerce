-- AlterTable
ALTER TABLE "Customer" ADD COLUMN     "messagePrefs" JSONB;

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "reviewRequestedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "WishlistItem" ADD COLUMN     "alertSentAt" TIMESTAMP(3),
ADD COLUMN     "alertSentPrice" INTEGER,
ADD COLUMN     "savedPrice" INTEGER;

