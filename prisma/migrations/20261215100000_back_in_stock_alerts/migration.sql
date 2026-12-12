-- "Notify me when it's back": a saved item can ask for one SMS when it (or, for a sold renewed unit,
-- another unit of the same model) is back in stock.
ALTER TABLE "WishlistItem" ADD COLUMN "stockAlert" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "WishlistItem" ADD COLUMN "stockAlertModel" TEXT;
ALTER TABLE "WishlistItem" ADD COLUMN "stockAlertSentAt" TIMESTAMP(3);
