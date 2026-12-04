-- Aditiva. Las cuentas existentes quedan en NULL y no reciben la introducción.
ALTER TABLE "users" ADD COLUMN "welcome_state" JSONB;
