-- Optional clock start so a spontaneous record can appear on the week grid.
ALTER TABLE "life_activity_logs"
  ADD COLUMN IF NOT EXISTS "start" TEXT;
