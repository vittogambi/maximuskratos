CREATE TABLE "week_plans" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "week_start" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "payload" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "week_plans_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "week_plans_user_id_week_start_key" ON "week_plans"("user_id", "week_start");

CREATE INDEX "week_plans_user_id_status_idx" ON "week_plans"("user_id", "status");

CREATE UNIQUE INDEX "week_plans_one_draft" ON "week_plans"("user_id") WHERE "status" = 'DRAFT';

ALTER TABLE "week_plans" ADD CONSTRAINT "week_plans_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
