package com.aianalyzer.jira;

import java.util.Map;
import org.springframework.stereotype.Component;

@Component
public class MockJiraClient implements JiraClient {

    private static final Map<String, JiraIssuePayload> SAMPLE_TICKETS = Map.of(
            "DEMO-101", new JiraIssuePayload(
                    "DEMO-101",
                    "User Login & JWT Session Validation",
                    """
                    Acceptance Criteria:
                    1. Valid credentials return HTTP 200 with JWT token and user role.
                    2. Invalid password returns HTTP 401 with generic error message.
                    3. Protected endpoints reject missing/expired tokens with HTTP 401.
                    4. UI displays inline validation errors on empty email or password.
                    """,
                    "user@local"
            ),
            "DEMO-102", new JiraIssuePayload(
                    "DEMO-102",
                    "Order Checkout API Payload & Form Submission",
                    """
                    Acceptance Criteria:
                    1. POST /api/orders accepts productId, quantity (> 0), and userId.
                    2. Negative or zero quantity returns HTTP 400 validation error.
                    3. UI checkout button disables during submission and shows order confirmation.
                    4. Unauthenticated checkout requests must return HTTP 401.
                    """,
                    "user@local"
            ),
            "DEMO-103", new JiraIssuePayload(
                    "DEMO-103",
                    "Admin User Management RBAC Enforcement",
                    """
                    Acceptance Criteria:
                    1. Only ADMIN can list, create, or update users on /api/admin/users.
                    2. Standard USER accounts receive HTTP 403 Forbidden on /api/admin/users/**.
                    3. Deactivated user accounts cannot sign in via /api/auth/login.
                    4. Security headers and JWT checks are enforced across all protected routes.
                    """,
                    "admin@local"
            )
    );

    @Override
    public JiraConnectionResult testConnection(String baseUrl, String email, String apiToken) {
        return new JiraConnectionResult(
                true,
                "MOCK",
                "Mock Jira mode active — built-in tickets (DEMO-101, DEMO-102, DEMO-103) and custom ticket inputs are ready."
        );
    }

    @Override
    public JiraIssuePayload fetchIssue(String baseUrl, String email, String apiToken, String jiraId) {
        String normalized = jiraId.trim().toUpperCase();
        return SAMPLE_TICKETS.getOrDefault(
                normalized,
                new JiraIssuePayload(
                        normalized,
                        "Mock Story for " + normalized,
                        "Acceptance Criteria:\n1. Verify backend API behavior for " + normalized
                                + ".\n2. Verify frontend UI flow and validation.\n3. Verify auth/RBAC security constraints.",
                        null
                )
        );
    }
}
