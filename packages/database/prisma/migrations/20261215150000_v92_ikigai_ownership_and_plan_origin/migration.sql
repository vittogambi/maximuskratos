-- V9.2 Additive Migration:
-- 1. H: Cross-device ownership for IkigaiSession (nullable user_id, compatible with anonymous sessions)
-- 2. I: Persistent discriminated provenance origin on PersonalPlan (nullable, preserves historical snapshots)

ALTER TABLE "ikigai_sessions"
  ADD COLUMN IF NOT EXISTS "user_id" TEXT,
  ADD COLUMN IF NOT EXISTS "claimed_at" TIMESTAMP(3);

CREATE INDEX IF NOT EXISTS "ikigai_sessions_user_id_last_activity_at_idx"
  ON "ikigai_sessions"("user_id", "last_activity_at");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ikigai_sessions_user_id_fkey'
  ) THEN
    ALTER TABLE "ikigai_sessions"
      ADD CONSTRAINT "ikigai_sessions_user_id_fkey"
      FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

ALTER TABLE "personal_plans"
  ADD COLUMN IF NOT EXISTS "origin_kind" TEXT,
  ADD COLUMN IF NOT EXISTS "origin_source_id" TEXT,
  ADD COLUMN IF NOT EXISTS "origin_version_id" TEXT,
  ADD COLUMN IF NOT EXISTS "origin_label" TEXT,
  ADD COLUMN IF NOT EXISTS "origin_captured_text" TEXT,
  ADD COLUMN IF NOT EXISTS "origin_captured_at" TIMESTAMP(3);
