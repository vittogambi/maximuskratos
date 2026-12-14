-- V8-F A7: Additive immutable routine snapshots (no destructive changes, no retroactive backfill)

CREATE TABLE IF NOT EXISTS "life_routine_snapshots" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "source" TEXT NOT NULL,
  "command_key" TEXT,
  "activity_count" INTEGER NOT NULL,
  "quantified_minutes" INTEGER NOT NULL,
  "unknown_duration_count" INTEGER NOT NULL,
  "payload" JSONB NOT NULL,
  "captured_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "life_routine_snapshots_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "life_routine_snapshots_user_id_command_key_key"
  ON "life_routine_snapshots"("user_id", "command_key");

CREATE INDEX IF NOT EXISTS "life_routine_snapshots_user_id_captured_at_idx"
  ON "life_routine_snapshots"("user_id", "captured_at");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'life_routine_snapshots_user_id_fkey'
  ) THEN
    ALTER TABLE "life_routine_snapshots"
      ADD CONSTRAINT "life_routine_snapshots_user_id_fkey"
      FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
