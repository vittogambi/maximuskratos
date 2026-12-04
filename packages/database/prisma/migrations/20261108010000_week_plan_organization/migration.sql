ALTER TABLE "week_plans" ADD COLUMN "review_completed_at" TIMESTAMP(3);
ALTER TABLE "week_plans" ADD COLUMN "organization_review" JSONB;

CREATE TABLE "week_plan_snapshots" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "week_start" TEXT NOT NULL,
    "week_plan_id" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "version" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "week_plan_snapshots_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "week_plan_snapshots_week_plan_id_created_at_idx" ON "week_plan_snapshots"("week_plan_id", "created_at");

ALTER TABLE "week_plan_snapshots" ADD CONSTRAINT "week_plan_snapshots_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "week_plan_snapshots" ADD CONSTRAINT "week_plan_snapshots_week_plan_id_fkey" FOREIGN KEY ("week_plan_id") REFERENCES "week_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;
