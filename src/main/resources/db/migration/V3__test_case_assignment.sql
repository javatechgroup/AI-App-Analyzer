ALTER TABLE test_cases ADD COLUMN assigned_to_user_id BIGINT NULL;
ALTER TABLE test_cases ADD COLUMN assigned_department VARCHAR(20) NULL;

ALTER TABLE test_cases ADD CONSTRAINT fk_test_cases_assignee FOREIGN KEY (assigned_to_user_id) REFERENCES users (id);

CREATE INDEX idx_test_cases_assignee ON test_cases (assigned_to_user_id);
