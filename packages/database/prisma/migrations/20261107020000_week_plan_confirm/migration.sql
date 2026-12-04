ALTER TABLE "week_plans" ADD COLUMN "confirmed_at" TIMESTAMP(3);
ALTER TABLE "week_plans" ADD COLUMN "confirm_command_key" TEXT;
ALTER TABLE "week_plans" ADD COLUMN "confirm_content_hash" TEXT;
ALTER TABLE "week_plans" ADD COLUMN "plan_id" TEXT;

ALTER TABLE "week_plans" ADD CONSTRAINT "week_plans_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "personal_plans"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE UNIQUE INDEX "week_plans_user_id_confirm_command_key_key" ON "week_plans"("user_id", "confirm_command_key") WHERE "confirm_command_key" IS NOT NULL;
