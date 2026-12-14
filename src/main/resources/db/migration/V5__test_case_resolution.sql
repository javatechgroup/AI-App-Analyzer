ALTER TABLE test_cases ADD COLUMN resolution_status VARCHAR(20) NOT NULL DEFAULT 'OPEN';
ALTER TABLE test_cases ADD COLUMN dev_fixed_by BIGINT NULL;
ALTER TABLE test_cases ADD COLUMN dev_fixed_at TIMESTAMP NULL;
ALTER TABLE test_cases ADD COLUMN dev_fix_note VARCHAR(500) NULL;
ALTER TABLE test_cases ADD COLUMN qa_closed_by BIGINT NULL;
ALTER TABLE test_cases ADD COLUMN qa_closed_at TIMESTAMP NULL;
ALTER TABLE test_cases ADD COLUMN qa_close_note VARCHAR(500) NULL;
