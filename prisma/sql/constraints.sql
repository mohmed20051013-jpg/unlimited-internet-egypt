-- Constraints Prisma cannot express. Idempotent: safe to run after every migration (npm run db:constraints).

-- One non-rejected participation per pseudonymous participant (anti-duplicate rule).
CREATE UNIQUE INDEX IF NOT EXISTS votes_one_active_per_participant
  ON votes (participant_id) WHERE status <> 'REJECTED';

-- A phone number (HMAC) can verify only one participation, whatever the method used.
DROP INDEX IF EXISTS vote_verifications_phone_once;
CREATE UNIQUE INDEX IF NOT EXISTS vote_verifications_phone_once
  ON vote_verifications (phone_hash)
  WHERE method IN ('PHONE_OTP', 'TELEGRAM_CONTACT') AND result = 'PASSED' AND phone_hash IS NOT NULL;

-- Answers and serial are immutable after creation: nobody (including admins) can alter the poll results.
CREATE OR REPLACE FUNCTION votes_answers_immutable() RETURNS trigger AS $$
BEGIN
  IF NEW.serial IS DISTINCT FROM OLD.serial
     OR NEW.governorate_id IS DISTINCT FROM OLD.governorate_id
     OR NEW.category_id IS DISTINCT FROM OLD.category_id
     OR NEW.problems IS DISTINCT FROM OLD.problems
     OR NEW.renewals IS DISTINCT FROM OLD.renewals
     OR NEW.stance IS DISTINCT FROM OLD.stance
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'vote answers and serial are immutable';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS votes_answers_immutable_trg ON votes;
CREATE TRIGGER votes_answers_immutable_trg
  BEFORE UPDATE ON votes FOR EACH ROW EXECUTE FUNCTION votes_answers_immutable();

-- Audit logs are append-only.
CREATE OR REPLACE FUNCTION audit_logs_append_only() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS audit_logs_append_only_trg ON audit_logs;
CREATE TRIGGER audit_logs_append_only_trg
  BEFORE UPDATE OR DELETE ON audit_logs FOR EACH ROW EXECUTE FUNCTION audit_logs_append_only();
