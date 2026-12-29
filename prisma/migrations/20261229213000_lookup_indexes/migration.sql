-- Indexes for lookups that had none (found while preparing the load test).
-- Each of these columns is searched on a page a customer or a company's staff opens, or on every
-- sign-in code request; without an index PostgreSQL read the whole table each time.

CREATE INDEX IF NOT EXISTS "OtpCode_ip_createdAt_idx" ON "OtpCode"("ip", "createdAt");
CREATE INDEX IF NOT EXISTS "EmailCode_ip_createdAt_idx" ON "EmailCode"("ip", "createdAt");
CREATE INDEX IF NOT EXISTS "QuoteRequest_customerId_idx" ON "QuoteRequest"("customerId");
CREATE INDEX IF NOT EXISTS "SecurityLink_customerId_idx" ON "SecurityLink"("customerId");
CREATE INDEX IF NOT EXISTS "BusinessPasswordReset_userId_idx" ON "BusinessPasswordReset"("userId");
CREATE INDEX IF NOT EXISTS "BusinessUser_organisationId_idx" ON "BusinessUser"("organisationId");
CREATE INDEX IF NOT EXISTS "BusinessInvite_organisationId_idx" ON "BusinessInvite"("organisationId");
CREATE INDEX IF NOT EXISTS "ApprovalRule_organisationId_idx" ON "ApprovalRule"("organisationId");
CREATE INDEX IF NOT EXISTS "BusinessAddress_organisationId_idx" ON "BusinessAddress"("organisationId");
CREATE INDEX IF NOT EXISTS "TradeInRequest_customerId_idx" ON "TradeInRequest"("customerId");
CREATE INDEX IF NOT EXISTS "Review_customerId_idx" ON "Review"("customerId");
CREATE INDEX IF NOT EXISTS "Review_orderId_idx" ON "Review"("orderId");
CREATE INDEX IF NOT EXISTS "ReturnRequest_orderId_idx" ON "ReturnRequest"("orderId");
