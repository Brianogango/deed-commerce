-- Searches that found nothing, counted per wording (E-commerce › Catalogue › Searches in the ERP).
CREATE TABLE "SearchMiss" (
    "query" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 1,
    "firstAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SearchMiss_pkey" PRIMARY KEY ("query")
);

CREATE INDEX "SearchMiss_lastAt_idx" ON "SearchMiss"("lastAt");
