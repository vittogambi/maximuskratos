-- Additive private-beta admission table. Does not alter existing accounts.
CREATE TABLE "beta_invitations" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by_id" TEXT NOT NULL,
    "revoked_at" TIMESTAMP(3),
    "revoked_by_id" TEXT,
    "accepted_at" TIMESTAMP(3),
    "accepted_user_id" TEXT,
    "last_mail_status" TEXT,
    "last_mail_at" TIMESTAMP(3),

    CONSTRAINT "beta_invitations_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "beta_invitations_email_key" ON "beta_invitations"("email");
CREATE UNIQUE INDEX "beta_invitations_token_hash_key" ON "beta_invitations"("token_hash");
CREATE UNIQUE INDEX "beta_invitations_accepted_user_id_key" ON "beta_invitations"("accepted_user_id");
CREATE INDEX "beta_invitations_created_at_idx" ON "beta_invitations"("created_at");
CREATE INDEX "beta_invitations_expires_at_idx" ON "beta_invitations"("expires_at");

ALTER TABLE "beta_invitations" ADD CONSTRAINT "beta_invitations_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "beta_invitations" ADD CONSTRAINT "beta_invitations_revoked_by_id_fkey" FOREIGN KEY ("revoked_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "beta_invitations" ADD CONSTRAINT "beta_invitations_accepted_user_id_fkey" FOREIGN KEY ("accepted_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
