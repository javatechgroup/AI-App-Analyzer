-- Collapse multi-tier Manager/QA/Discipline roles into ADMIN and USER
UPDATE users
SET role = 'USER'
WHERE role <> 'ADMIN';

ALTER TABLE users DROP CONSTRAINT IF EXISTS fk_users_manager;
ALTER TABLE users DROP COLUMN IF EXISTS manager_id;
ALTER TABLE users DROP COLUMN IF EXISTS department;

-- Normalize any legacy CLOSED runs or case resolution states
UPDATE test_runs
SET status = 'COMPLETED', closed_by = NULL, closed_at = NULL, close_note = NULL
WHERE status = 'CLOSED';

UPDATE test_cases
SET resolution_status = 'OPEN'
WHERE resolution_status <> 'OPEN';
