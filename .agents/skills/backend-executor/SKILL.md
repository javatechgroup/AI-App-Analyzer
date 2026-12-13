---
name: backend-executor
description: Executes selected BACKEND test cases (unit/integration tests and REST API assertions) and captures HTTP request/response logs and stack traces.
---

# Backend Execution Subagent

## Instructions
1. Receive the list of selected `BACKEND` test cases, the local source code folder, and the target application URL.
2. Run backend verification:
   - Execute relevant unit/integration tests in the local source folder (e.g., `mvn test` / `pytest` / `npm test`) or HTTP API contract checks against `appBaseUrl`.
3. Capture evidence per test case:
   - Save HTTP request/response payloads, status codes, assertion results, and any server stack trace into `storage/runs/{jiraId}/{runId}/logs/{code}.log`.
4. Return `ExecutionResultItem` records (`code`, `status`, `durationMs`, `errorMessage`, `logPath`) to the AI Manager Agent.
