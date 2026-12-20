ALTER TABLE "Customer" ADD COLUMN "erpSyncState" TEXT NOT NULL DEFAULT 'pending',
 ADD COLUMN "erpSyncAt" TIMESTAMP(3), ADD COLUMN "erpSyncVersion" INTEGER NOT NULL DEFAULT 0;
UPDATE "Customer" SET "erpSyncState"='linked' WHERE "erpContactId" IS NOT NULL;
CREATE INDEX "Customer_erpSyncState_erpSyncAt_idx" ON "Customer" ("erpSyncState","erpSyncAt");
CREATE TABLE "ErpContactEvent" (
 "id" TEXT PRIMARY KEY, "customerId" TEXT NOT NULL REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "outcome" TEXT NOT NULL
);
CREATE INDEX "ErpContactEvent_at_idx" ON "ErpContactEvent" ("at");
CREATE INDEX "ErpContactEvent_customerId_idx" ON "ErpContactEvent" ("customerId");

-- Queue profile changes in the same transaction, even if the after-response hook never runs.
CREATE FUNCTION queue_contact_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF (NEW."firstName", NEW."lastName", NEW.phone, NEW.email, NEW."emailVerifiedAt")
 IS DISTINCT FROM (OLD."firstName", OLD."lastName", OLD.phone, OLD.email, OLD."emailVerifiedAt") THEN
  NEW."erpSyncVersion" := OLD."erpSyncVersion" + 1;
  IF OLD."erpSyncState" <> 'sending' THEN NEW."erpSyncState" := 'pending'; END IF;
 END IF;
 RETURN NEW;
END;
$$;
CREATE TRIGGER contact_changed BEFORE UPDATE OF "firstName", "lastName", phone, email, "emailVerifiedAt"
ON "Customer" FOR EACH ROW EXECUTE FUNCTION queue_contact_change();
