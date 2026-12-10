-- Additive life-domain tables. No existing columns are altered.

CREATE TABLE "life_activities" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "catalog_key" TEXT,
    "archived_at" DATE,
    "policy_revision" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "life_activities_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "life_activities_kind_check" CHECK ("kind" IN ('BLOCK', 'METRIC'))
);

CREATE TABLE "life_policy_versions" (
    "id" TEXT NOT NULL,
    "activity_id" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "effective_from" DATE NOT NULL,
    "effective_to" DATE,
    "title" TEXT NOT NULL,
    "type_key" TEXT NOT NULL,
    "territory" TEXT,
    "commitment" TEXT NOT NULL,
    "tracking" TEXT NOT NULL,
    "incorporation" TEXT NOT NULL,
    "exclusive" BOOLEAN NOT NULL DEFAULT true,
    "schedule" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "life_policy_versions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "life_policy_versions_id_activity_id_key" UNIQUE ("id", "activity_id"),
    CONSTRAINT "life_policy_versions_interval_check" CHECK ("effective_to" IS NULL OR "effective_to" > "effective_from"),
    CONSTRAINT "life_policy_versions_territory_check" CHECK ("territory" IS NULL OR "territory" IN ('MENTALIDAD', 'FINANZAS', 'RELACIONES', 'SALUD_FISICA')),
    CONSTRAINT "life_policy_versions_commitment_check" CHECK ("commitment" IN ('NON_NEGOTIABLE', 'REQUIRED', 'DESIRED', 'DISPENSABLE')),
    CONSTRAINT "life_policy_versions_tracking_check" CHECK ("tracking" IN ('NONE', 'OPTIONAL', 'REQUIRED')),
    CONSTRAINT "life_policy_versions_incorporation_check" CHECK ("incorporation" IN ('INCORPORATED', 'ASPIRATIONAL'))
);

CREATE TABLE "life_occurrences" (
    "id" TEXT NOT NULL,
    "activity_id" TEXT NOT NULL,
    "policy_id" TEXT NOT NULL,
    "week_start" TEXT NOT NULL,
    "slot" INTEGER NOT NULL,
    "habitual_key" TEXT NOT NULL,
    "line_ordinal" INTEGER NOT NULL,
    "origin" TEXT NOT NULL,
    "shield" TEXT,
    "nominal_minutes" INTEGER,
    "planned_day" TEXT,
    "planned_start" TEXT,
    "planned_end" TEXT,
    "spans_next_day" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "life_occurrences_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "life_occurrences_activity_id_week_start_slot_key" UNIQUE ("activity_id", "week_start", "slot"),
    CONSTRAINT "life_occurrences_activity_id_week_start_habitual_key_line_ordinal_key" UNIQUE ("activity_id", "week_start", "habitual_key", "line_ordinal"),
    CONSTRAINT "life_occurrences_shield_minutes_check" CHECK ("shield" IS NULL OR "nominal_minutes" IS NOT NULL),
    CONSTRAINT "life_occurrences_origin_check" CHECK ("origin" IN ('PROJECTED', 'WEEK')),
    CONSTRAINT "life_occurrences_status_check" CHECK ("status" IN ('EXPECTED', 'MOVED', 'CANCELLED', 'EXCEPTED', 'EXTRA'))
);

CREATE TABLE "life_week_realizations" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "week_start" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "life_week_realizations_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "life_week_realizations_user_id_week_start_key" UNIQUE ("user_id", "week_start")
);

CREATE TABLE "life_commands" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "command_key" TEXT NOT NULL,
    "payload_hash" TEXT NOT NULL,
    "result" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "life_commands_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "life_commands_user_id_command_key_key" UNIQUE ("user_id", "command_key")
);

CREATE INDEX "life_activities_user_id_idx" ON "life_activities"("user_id");
CREATE INDEX "life_policy_versions_activity_id_effective_from_idx" ON "life_policy_versions"("activity_id", "effective_from");
CREATE UNIQUE INDEX "life_policy_versions_one_open" ON "life_policy_versions"("activity_id") WHERE "effective_to" IS NULL;
CREATE INDEX "life_occurrences_activity_id_week_start_idx" ON "life_occurrences"("activity_id", "week_start");

ALTER TABLE "life_activities" ADD CONSTRAINT "life_activities_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "life_policy_versions" ADD CONSTRAINT "life_policy_versions_activity_id_fkey" FOREIGN KEY ("activity_id") REFERENCES "life_activities"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "life_occurrences" ADD CONSTRAINT "life_occurrences_activity_id_fkey" FOREIGN KEY ("activity_id") REFERENCES "life_activities"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "life_occurrences" ADD CONSTRAINT "life_occurrences_policy_id_activity_id_fkey" FOREIGN KEY ("policy_id", "activity_id") REFERENCES "life_policy_versions"("id", "activity_id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "life_week_realizations" ADD CONSTRAINT "life_week_realizations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "life_commands" ADD CONSTRAINT "life_commands_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE OR REPLACE FUNCTION life_policy_versions_final_check()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  activity TEXT;
BEGIN
  activity := COALESCE(NEW.activity_id, OLD.activity_id);
  IF EXISTS (
    SELECT 1
    FROM life_policy_versions a
    JOIN life_policy_versions b
      ON a.activity_id = b.activity_id
     AND a.id < b.id
    WHERE a.activity_id = activity
      AND daterange(a.effective_from, a.effective_to, '[)') && daterange(b.effective_from, b.effective_to, '[)')
  ) THEN
    RAISE EXCEPTION 'LIFE_POLICY_OVERLAP'
      USING ERRCODE = '23P01';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM (
      SELECT effective_from, effective_to,
             lead(effective_from) OVER (ORDER BY effective_from) AS next_from
      FROM life_policy_versions
      WHERE activity_id = activity
    ) chained
    WHERE next_from IS NOT NULL
      AND effective_to IS DISTINCT FROM next_from
  ) THEN
    RAISE EXCEPTION 'LIFE_POLICY_GAP'
      USING ERRCODE = '23P01';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM life_policy_versions
    WHERE activity_id = activity
      AND effective_to IS NULL
      AND effective_from <> (
        SELECT max(effective_from) FROM life_policy_versions WHERE activity_id = activity
      )
  ) THEN
    RAISE EXCEPTION 'LIFE_POLICY_OPEN_NOT_LAST'
      USING ERRCODE = '23P01';
  END IF;
  RETURN NULL;
END;
$$;

CREATE CONSTRAINT TRIGGER life_policy_versions_final
AFTER INSERT OR UPDATE OR DELETE ON life_policy_versions
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW
EXECUTE PROCEDURE life_policy_versions_final_check();
