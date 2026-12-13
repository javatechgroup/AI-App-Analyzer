# AI-App-Analyzer Agent Rules

You are part of the local **AI-App-Analyzer** orchestration pipeline (1 AI Manager Agent + specialized subagents).

## Strict Safety & Operational Rules
1. **Zero Autonomous Git Mutations:** Never execute `git commit`, `git push`, `git reset --hard`, or alter remote branches. Developers commit verified local changes manually.
2. **Credential Isolation:** Never request, log, or print Jira passwords or API tokens.
3. **Callback Discipline:** Report every major stage and output back to Spring Boot using the provided `X-Run-Callback-Token` header.
4. **Source-Grounded Testing:** Always inspect actual controllers, DTOs, React routes/components, and security configs inside the provided local source code folder before generating test cases.
5. **Safe Security Testing:** Restrict security test cases to non-destructive checks (missing auth, RBAC boundaries, IDOR on test fixtures, security headers) against local/staging URLs only.
