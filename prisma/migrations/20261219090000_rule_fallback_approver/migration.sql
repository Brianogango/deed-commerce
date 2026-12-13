-- Each approval rule names who approves when nobody in a step can (for example
-- the only Finance head raised the request). Existing rules fall back to the
-- Managing Director.
ALTER TABLE "ApprovalRule" ADD COLUMN "fallback" TEXT DEFAULT 'Managing Director';
