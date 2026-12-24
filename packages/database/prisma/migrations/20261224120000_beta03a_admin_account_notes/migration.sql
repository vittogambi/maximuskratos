-- BETA-03A: Additive internal support notes table for ADMIN and SUPER_ADMIN.
-- Notes are strictly internal and never exposed to member endpoints.

CREATE TABLE IF NOT EXISTS "admin_account_notes" (
  "id" TEXT NOT NULL,
  "target_user_id" TEXT NOT NULL,
  "author_id" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "admin_account_notes_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "admin_account_notes_target_user_id_fkey"
    FOREIGN KEY ("target_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "admin_account_notes_author_id_fkey"
    FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "admin_account_notes_target_user_id_created_at_id_idx"
  ON "admin_account_notes"("target_user_id", "created_at", "id");

CREATE INDEX IF NOT EXISTS "admin_account_notes_author_id_created_at_idx"
  ON "admin_account_notes"("author_id", "created_at");
