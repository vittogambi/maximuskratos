-- Destructive only on the disposable database mk_life_phase1_rollback.
-- Product rollback leaves these tables in place.

DROP TRIGGER IF EXISTS life_policy_versions_final ON life_policy_versions;
DROP FUNCTION IF EXISTS life_policy_versions_final_check();
DROP TABLE IF EXISTS "life_commands";
DROP TABLE IF EXISTS "life_occurrences";
DROP TABLE IF EXISTS "life_week_realizations";
DROP TABLE IF EXISTS "life_policy_versions";
DROP TABLE IF EXISTS "life_activities";
