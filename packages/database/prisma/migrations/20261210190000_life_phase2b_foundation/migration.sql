-- Additive foundation draft, confirmation and metric configuration. No existing columns altered.

CREATE TABLE "life_foundation_drafts" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "schema_version" INTEGER NOT NULL,
    "revision" INTEGER NOT NULL,
    "payload" JSONB NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "life_foundation_drafts_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "life_foundation_drafts_user_id_key" ON "life_foundation_drafts"("user_id");

ALTER TABLE "life_foundation_drafts"
    ADD CONSTRAINT "life_foundation_drafts_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "life_foundations" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "confirmed_at" TIMESTAMP(3) NOT NULL,
    "draft_revision" INTEGER NOT NULL,
    "mapping" JSONB NOT NULL,

    CONSTRAINT "life_foundations_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "life_foundations_user_id_key" ON "life_foundations"("user_id");

ALTER TABLE "life_foundations"
    ADD CONSTRAINT "life_foundations_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "life_metric_configs" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "catalog_key" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "aggregation" TEXT NOT NULL,
    "period" TEXT NOT NULL,
    "target_op" TEXT,
    "target_value" INTEGER,
    "tracking" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "life_metric_configs_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "life_metric_configs_aggregation_check" CHECK ("aggregation" IN ('sum', 'replace')),
    CONSTRAINT "life_metric_configs_period_check" CHECK ("period" IN ('daily')),
    CONSTRAINT "life_metric_configs_target_op_check" CHECK ("target_op" IS NULL OR "target_op" IN ('at_least', 'at_most')),
    CONSTRAINT "life_metric_configs_tracking_check" CHECK ("tracking" IN ('NONE', 'OPTIONAL', 'REQUIRED')),
    CONSTRAINT "life_metric_configs_catalog_key_check" CHECK ("catalog_key" IN ('water', 'steps', 'caffeine', 'sleep-log'))
);

CREATE UNIQUE INDEX "life_metric_configs_user_id_catalog_key_key" ON "life_metric_configs"("user_id", "catalog_key");
CREATE INDEX "life_metric_configs_user_id_idx" ON "life_metric_configs"("user_id");

ALTER TABLE "life_metric_configs"
    ADD CONSTRAINT "life_metric_configs_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
