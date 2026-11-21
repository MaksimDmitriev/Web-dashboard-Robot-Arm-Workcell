BEGIN;

ALTER TABLE "commands" RENAME TO "events";
ALTER TABLE "events" RENAME CONSTRAINT "commands_pkey" TO "events_pkey";
ALTER INDEX "commands_occurred_at_idx" RENAME TO "events_occurred_at_idx";
ALTER TABLE "events" ADD COLUMN "params" JSONB NOT NULL DEFAULT '{}';

COMMIT;
