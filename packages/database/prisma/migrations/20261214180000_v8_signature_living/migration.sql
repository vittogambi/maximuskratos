-- V8 Signature Living Experience: additive migration (A3, A4, A5, A6, D)
-- 1. Add PARTIAL to ActionRecordStatus enum
ALTER TYPE "ActionRecordStatus" ADD VALUE IF NOT EXISTS 'PARTIAL';

-- 2. Extend ActionRecord with stable occurrence_key and optional actual_minutes
ALTER TABLE "action_records"
  ADD COLUMN IF NOT EXISTS "occurrence_key" TEXT NOT NULL DEFAULT 'default',
  ADD COLUMN IF NOT EXISTS "actual_minutes" INTEGER;

DROP INDEX IF EXISTS "action_records_action_id_day_key";
CREATE UNIQUE INDEX IF NOT EXISTS "action_records_action_id_day_occurrence_key_key"
  ON "action_records"("action_id", "day", "occurrence_key");
CREATE INDEX IF NOT EXISTS "action_records_action_id_day_idx"
  ON "action_records"("action_id", "day");

-- 3. Extend DailyReflection with deep_note and optional explicit links
ALTER TABLE "daily_reflections"
  ADD COLUMN IF NOT EXISTS "deep_note" TEXT,
  ADD COLUMN IF NOT EXISTS "linked_activity_id" TEXT,
  ADD COLUMN IF NOT EXISTS "linked_plan_id" TEXT,
  ADD COLUMN IF NOT EXISTS "linked_action_id" TEXT,
  ADD COLUMN IF NOT EXISTS "linked_territory" TEXT;

-- 4. Create LifeActivityLog for habitual and spontaneous activity records without requiring a plan
CREATE TABLE IF NOT EXISTS "life_activity_logs" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "day" TEXT NOT NULL,
  "source" TEXT NOT NULL DEFAULT 'SPONTANEOUS',
  "life_activity_id" TEXT,
  "occurrence_id" TEXT,
  "title" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'DONE',
  "actual_minutes" INTEGER,
  "note" TEXT,
  "linked_action_id" TEXT,
  "linked_plan_id" TEXT,
  "revision" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "life_activity_logs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "life_activity_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "life_activity_logs_user_id_day_idx"
  ON "life_activity_logs"("user_id", "day");
CREATE INDEX IF NOT EXISTS "life_activity_logs_user_id_life_activity_id_idx"
  ON "life_activity_logs"("user_id", "life_activity_id");

-- 5. Create LifeWeekReview for general weekly review (works with or without plans)
CREATE TABLE IF NOT EXISTS "life_week_reviews" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "week_start" TEXT NOT NULL,
  "note" TEXT,
  "decision" TEXT,
  "adjustment_summary" TEXT,
  "applied_scope" TEXT,
  "saved_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "life_week_reviews_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "life_week_reviews_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "life_week_reviews_user_id_week_start_key"
  ON "life_week_reviews"("user_id", "week_start");
CREATE INDEX IF NOT EXISTS "life_week_reviews_user_id_week_start_idx"
  ON "life_week_reviews"("user_id", "week_start");
