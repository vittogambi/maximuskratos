-- Additive V7 migration: explicit PlanAction <-> LifeActivity semantic links (with history via unlinked_at)
-- and private, optional DailyReflection entries (separate from Matriz v2 & scoring).

CREATE TABLE IF NOT EXISTS "plan_action_activity_links" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "plan_action_id" TEXT NOT NULL,
    "life_activity_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "unlinked_at" TIMESTAMP(3),

    CONSTRAINT "plan_action_activity_links_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "plan_action_activity_links_user_id_unlinked_at_idx" ON "plan_action_activity_links"("user_id", "unlinked_at");
CREATE INDEX IF NOT EXISTS "plan_action_activity_links_plan_action_id_idx" ON "plan_action_activity_links"("plan_action_id");
CREATE INDEX IF NOT EXISTS "plan_action_activity_links_life_activity_id_idx" ON "plan_action_activity_links"("life_activity_id");

DO $$ BEGIN
  ALTER TABLE "plan_action_activity_links" ADD CONSTRAINT "plan_action_activity_links_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "plan_action_activity_links" ADD CONSTRAINT "plan_action_activity_links_plan_action_id_fkey" FOREIGN KEY ("plan_action_id") REFERENCES "plan_actions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "plan_action_activity_links" ADD CONSTRAINT "plan_action_activity_links_life_activity_id_fkey" FOREIGN KEY ("life_activity_id") REFERENCES "life_activities"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS "daily_reflections" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "feeling" TEXT,
    "note" TEXT,
    "follow_up" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "daily_reflections_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "daily_reflections_user_id_day_key" ON "daily_reflections"("user_id", "day");
CREATE INDEX IF NOT EXISTS "daily_reflections_user_id_day_idx" ON "daily_reflections"("user_id", "day");

DO $$ BEGIN
  ALTER TABLE "daily_reflections" ADD CONSTRAINT "daily_reflections_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
