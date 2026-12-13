ALTER TABLE rca_plans ADD COLUMN test_case_id BIGINT NULL;
ALTER TABLE rca_plans ADD COLUMN test_case_code VARCHAR(30) NULL;
ALTER TABLE rca_plans ADD COLUMN assigned_to_user_id BIGINT NULL;
ALTER TABLE rca_plans ADD COLUMN assigned_department VARCHAR(20) NULL;

ALTER TABLE rca_plans ADD CONSTRAINT fk_rca_test_case FOREIGN KEY (test_case_id) REFERENCES test_cases (id);
ALTER TABLE rca_plans ADD CONSTRAINT fk_rca_assignee FOREIGN KEY (assigned_to_user_id) REFERENCES users (id);

CREATE INDEX idx_rca_plans_run_id ON rca_plans (run_id);
CREATE INDEX idx_rca_plans_assignee ON rca_plans (assigned_to_user_id);
