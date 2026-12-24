-- Additive provenance for the first private-beta invitation, issued before any user exists.
ALTER TABLE "beta_invitations" ALTER COLUMN "created_by_id" DROP NOT NULL;
ALTER TABLE "beta_invitations" ADD COLUMN "created_by_system" TEXT;

ALTER TABLE "beta_invitations" DROP CONSTRAINT "beta_invitations_created_by_id_fkey";
ALTER TABLE "beta_invitations" ADD CONSTRAINT "beta_invitations_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "beta_invitations" ADD CONSTRAINT "beta_invitations_creator_provenance_chk" CHECK (
  ("created_by_id" IS NOT NULL AND "created_by_system" IS NULL)
  OR ("created_by_id" IS NULL AND "created_by_system" IS NOT NULL)
);
