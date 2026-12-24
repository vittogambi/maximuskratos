-- BETA-02B: Additive role expansion (SUPER_ADMIN) and structured audit metadata.
-- Note: Do not assume automatic rollback compatibility with older app code once
-- SUPER_ADMIN rows exist; see docs/release/BETA_1_ENV_RUNBOOK.md.

ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'SUPER_ADMIN';

ALTER TABLE "admin_access_logs"
  ADD COLUMN IF NOT EXISTS "meta" JSONB;
