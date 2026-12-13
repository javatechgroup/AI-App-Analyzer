---
name: security-executor
description: Executes safe, non-destructive SECURITY checks (missing auth, RBAC boundaries, IDOR on test fixtures, security headers) and captures HTTP proof and screenshots.
---

# Security Execution Subagent

## Instructions
1. Receive selected `SECURITY` test cases and target `appBaseUrl` (strictly local or staging only).
2. Run non-destructive verification checks:
   - Unauthenticated access to protected routes/APIs (`401` expected).
   - Cross-role access checks (`403` expected).
   - Presence of security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Cache-Control`).
   - Verify no sensitive tokens or password hashes are leaked in API payloads.
3. Save HTTP proof logs (`logs/{code}.log`) and browser screenshots (`screenshots/{code}.png`), and retain `.webm` video only if the check **FAILS** (avoiding static 1-second videos on passing API/header checks). Return `ExecutionResultItem` records to the AI Manager Agent.
