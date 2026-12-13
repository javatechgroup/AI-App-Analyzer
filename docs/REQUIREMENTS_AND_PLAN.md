# AI-App-Analyzer — Complete Product Requirements & Implementation Plan

**Version:** 1.0  
**Target Workspace:** `e:\AI-App-Analyzer`  
**Stack:** React 19 (TypeScript + Vite + Tailwind CSS) · Java 21 / Spring Boot (Virtual Threads, Root Maven Project) · H2 File DB (Dev) / PostgreSQL (Prod) · Playwright · Local Antigravity Agent & Subagents

---

## 1. Executive Summary & Product Vision

**AI-App-Analyzer** is a local-first, evidence-backed QA automation and bug-resolution platform. Given a **Jira Ticket ID** and a **local source code folder**, the platform:

1. Fetches the Jira ticket details and acceptance criteria securely via Spring Boot.
2. Dispatches a local **Antigravity Manager Agent**, which coordinates specialized subagents.
3. Generates **Backend**, **Frontend**, and **Security** test cases grounded in the actual source code.
4. Executes those test cases in parallel using specialized subagents (**Backend unit/API runner** + **Playwright** for Frontend UI & Security), capturing screenshots/videos for UI/Security and HTTP logs/stack traces for Backend.
5. Streams live step-by-step progress and compiles an execution report stored in persistent history.
6. Supports **Root Cause Analysis (RCA)**, discipline-based failure assignment/escalation, **Engineer-approved local code fixes** (with zero autonomous Git commits), and **Before vs. After re-verification**.

---

## 2. User Hierarchy & Role-Based Access Control (RBAC)

### 2.1 Organizational Hierarchy
1. **Admin (`ADMIN`)** — Top-level administrator who creates and manages discipline **Managers** (`QA`, `UI`, `DEV`, `SECURITY`) and global/project settings.
2. **Discipline Managers (`MANAGER`)** — Each Manager creates, modifies, and deactivates **only** team members within their own discipline:
   * **QA Manager** (`department = QA`) -> manages **`QA_TESTER`**
   * **UI Manager** (`department = UI`) -> manages **`UI_DEVELOPER`**
   * **DEV Manager** (`department = DEV`) -> manages **`BACKEND_DEVELOPER`**
   * **Security Manager** (`department = SECURITY`) -> manages **`SECURITY_ENGINEER`**
3. **Team Members** — Execute workflows and resolve issues within their discipline.

### 2.2 Permission Matrix

| Capability | Admin | QA Mgr | UI / DEV / Sec Mgr | QA Tester | UI Dev / Backend Dev / Sec Eng |
| :--- | :---: | :---: | :---: | :---: | :---: |
| Create / Modify Managers (`QA`, `UI`, `DEV`, `SECURITY`) | ✅ | ❌ | ❌ | ❌ | ❌ |
| Create / Modify Team Members *(own department only)* | ❌ | ✅ (`QA_TESTER`) | ✅ *(own dept)* | ❌ | ❌ |
| Configure Projects (Jira credentials, local folder, App URL) | ✅ | ✅ | ✅ | ✅ *(select/override)* | ✅ *(select/override)* |
| Start Analysis Run (Jira ID + Local Folder) | ❌ | ✅ | ✅ | ✅ | ✅ |
| Review / Select Generated Test Cases & Execute | ❌ | ✅ | ✅ | ✅ | ✅ |
| View Live Progress, History, Reports, Screenshots & Videos | ✅ | ✅ | ✅ | ✅ | ✅ |
| Generate / Re-generate RCA & Proposed Fix Plan | ❌ | ✅ | ✅ | ✅ | ✅ |
| Assign Failure to Engineer or Escalate to Manager | ❌ | ✅ | ✅ *(reassign)* | ✅ | ✅ |
| **Approve / Reject & Execute Code Fix Plan** | ❌ | ❌ | ❌ *(Reject only)* | ❌ | ✅ |
| Commit & Push Verified Code to Git Manually | — | — | — | — | ✅ *(outside app)* |

---

## 3. Functional Requirements

### FR-01: Authentication & User Hierarchy Management
* Users authenticate with email and password via **Spring Security + JWT**.
* `ADMIN` has a dedicated screen/API to create, edit, and activate/deactivate `MANAGER` accounts across `QA`, `UI`, `DEV`, and `SECURITY`.
* Each `MANAGER` has a team management screen/API strictly scoped to `department = currentManager.department` and `manager_id = currentManager.id`.
* In the `dev` profile (H2), seed demo accounts on startup for `ADMIN`, all 4 `MANAGER`s, and all 4 team roles so every workflow can be tested immediately.

### FR-02: Project Configuration
* A Project stores:
  * Project Name
  * **Jira Credentials:** Jira Base URL, Account Email, and API Token (encrypted at rest in Spring Boot).
  * **Mandatory Local Source Code Folder Path** (e.g., `E:\projects\my-app`). *No Git URL, Git PAT, or Git integration is required.*
  * **Target Application URL** (e.g., `http://localhost:3000` or staging URL).
* Provide a **"Test Jira Connection"** button that verifies credentials against the Jira REST API before saving.

### FR-03: Initiating an Analysis Run
* After login, a user selects a saved Project, confirms or overrides the **Local Source Code Folder Path**, and enters a **Jira ID** (e.g., `PROJ-142`).
* Spring Boot creates a `TestRun` record with a unique `runId`, generates a short-lived per-run internal callback token, and kicks off the workflow asynchronously.

### FR-04: Jira Ticket Ingestion
* Spring Boot fetches the Jira issue summary, description, acceptance criteria, status, priority, assignee email, and attachments via Jira REST API.
* Jira credentials remain strictly inside Spring Boot and are **never** sent to Antigravity or LLM prompts.

### FR-05: Local Antigravity Manager Agent Bridge (Pure Java)
* Spring Boot triggers the local **Antigravity Manager Agent** via a pure Java `AgentBridge` service (using Antigravity's local HTTP+JSON `ConversationService` or `agy` CLI `ProcessBuilder`, cleanly abstracted behind a Java interface so Spring AI MCP Server can be added in v2).
* The Manager Agent receives only: `runId`, sanitized Jira issue content, local source folder path, target App URL, callback base URL, and the per-run callback token.

### FR-06: Context-Aware Test Case Generation
* The Manager Agent invokes the **Test Case Generator Subagent**, which reads both the Jira acceptance criteria and the local codebase (API controllers, DTOs, validation annotations, frontend routes/components, auth/RBAC rules).
* It produces structured test cases grouped into:
  * **Backend (`BACKEND`):** API contracts, status codes, validation, edge cases.
  * **Frontend (`FRONTEND`):** User flows, form errors, state changes, responsive UI checks.
  * **Security (`SECURITY`):** Safe non-destructive checks (missing auth, RBAC violations, IDOR checks on test fixtures, security headers).
* Results are posted to Spring Boot and displayed in React.

### FR-07: Interactive Test Plan Review
* Before execution, React displays generated test cases with checkboxes so the user can include/exclude cases or edit details, then click **"Execute Selected Tests"** (with an optional auto-execute setting per run).

### FR-08: Parallel Multi-Agent Execution (Backend, Frontend & Security)
* The single **AI Manager Agent** dispatches selected test cases in parallel to **3 specialized execution subagents**:
  * **Backend Execution Subagent:** Runs backend unit/integration tests (`mvn test` / JUnit / MockMvc / pytest) and REST API contract tests (`RestAssured` / Playwright `APIRequestContext`).
  * **Frontend (Playwright) Execution Subagent:** Runs Playwright browser UI specs (`.spec.ts`) in Chromium against the target App URL.
  * **Security Execution Subagent:** Runs safe non-destructive API & browser security checks (auth, RBAC, IDOR, headers, cookies).

### FR-09: Evidence Capture (Logs, Screenshots, Videos & Traces)
* Each execution subagent captures discipline-appropriate evidence:
  * **Backend tests:** HTTP request/response payloads, status codes, assertion summaries, and server stack traces (`.log` / `.json`).
  * **Frontend & Security tests (Playwright):**
    * **Passed tests:** Screenshot(s) + timing + request/response summary as proof of success.
    * **Failed tests:** Full `.webm` video recording, failure `.png` screenshot, Playwright `.zip` trace, browser console errors, and failed network logs.
* Artifacts are stored on disk under `storage/runs/{jiraId}/{runId}/` and served securely by Spring Boot to React.

### FR-10: Real-Time Progress Streaming
* Every step (`FETCHING_JIRA`, `GENERATING_TESTS`, `AWAITING_SELECTION`, `RUNNING_BACKEND`, `RUNNING_FRONTEND`, `RUNNING_SECURITY`, `COMPILING_REPORT`, `GENERATING_RCA`, `APPLYING_FIX`, `REVERIFYING`) and per-test update is pushed by the Manager Agent to Spring Boot and streamed immediately to React via **Server-Sent Events (SSE)**.

### FR-11: Report Generation (AI Manager) & Execution History
* The single **AI Manager Agent** aggregates all results returned by the Backend, Frontend, and Security subagents, writes an executive summary (counts, pass/fail breakdown, key failure highlights), and posts the unified report to Spring Boot (`POST /api/internal/runs/{runId}/report`).
* All runs, test cases, events, and RCA plans are persisted in **H2 (dev)** / **PostgreSQL (prod)** and grouped by **Jira ID** so users can view complete historical timelines.
* Users can **"Pin / Keep Evidence"** on final verified runs; unpinned raw videos/traces older than 14–30 days are eligible for automated cleanup while keeping DB reports forever.

### FR-12: Failure Assignment, Escalation & RCA Generation
* When tests fail, either **QA** or an **Engineer** can click **"Generate RCA"**.
* The **RCA Subagent** inspects the failure logs/videos/traces and local source code to produce:
  1. **Root Cause Summary** & issue classification (`APP_BUG`, `TEST_SCRIPT_BUG`, `ENV_CONFIG`).
  2. **Proposed Resolution Plan** (affected files + proposed code diff + list of tests to re-run).
* **Assignment / Escalation:**
  * QA can assign a failed run directly to a **`UI_DEVELOPER`**, **`BACKEND_DEVELOPER`**, or **`SECURITY_ENGINEER`** (auto-suggesting the Jira Assignee if matched), leave it in a department queue, **or escalate it to a discipline `MANAGER`**.
  * A `MANAGER` can triage escalated failures and reassign them to engineers in their department.

### FR-13: Engineer Approval Gate, Local Resolution & Re-Verification
* Only **`UI_DEVELOPER`**, **`BACKEND_DEVELOPER`**, and **`SECURITY_ENGINEER`** can click **"Approve & Execute Plan"**.
* Upon approval:
  1. The Resolution Subagent patches the approved changes **only in the local source code folder** (strictly **NO `git commit` and NO `git push`**).
  2. Spring Boot creates a linked `REVERIFY` run (`parent_run_id = originalRunId`) and re-runs the previously failed (plus impacted) tests via Playwright.
  3. React displays a **Before vs. After Verification Report** showing the original failures alongside the new passing screenshots/videos.
* The Engineer inspects the local diff and **commits/pushes to Git manually** outside the application.

---

## 4. Non-Functional Requirements

* **NFR-01 (Security & Credential Isolation):** Jira API tokens encrypted at rest (AES-GCM); never logged or included in AI agent prompts. Internal agent callback endpoints require a per-run bearer/header token.
* **NFR-02 (Zero Autonomous Git Mutations):** Agents must never execute `git commit`, `git push`, `git reset --hard`, or alter remote repositories.
* **NFR-03 (Database Portability):** Use standard JPA + ANSI SQL so local development runs on file-based **H2** (`jdbc:h2:file:E:/ai-analyzedb/analyzerdb`) and production switches to **PostgreSQL** via Spring profile configuration.
* **NFR-04 (Java 21 Virtual Threads & Non-Blocking Real-Time UX):** Backend targets **Java 21** with **Spring Boot Virtual Threads** enabled (`spring.threads.virtual.enabled=true`) so blocking Jira HTTP calls, `AgentBridge` orchestration, SSE streams, and file streaming scale cleanly without reactive complexity.
* **NFR-05 (Safe Security Testing):** Security test cases must be strictly non-destructive (no DoS, brute-force account lockouts, or destructive SQL mutations) and restricted to local/staging environments.
* **NFR-06 (Disk Management):** Heavy media artifacts (`.png`, `.webm`, `.zip`) live on disk, never as BLOBs in the database, with configurable retention cleanup.
* **NFR-07 (Architectural Verification):** Root Maven build enforces architectural rules via `io.github.javatechgroup:architecture-guard-maven-plugin:1.0.7` (`check` goal, `ratchet=true`, output in `${project.basedir}/reports`).

---

## 5. System Architecture & Workspace Structure

### 5.1 Workspace Layout (`e:\AI-App-Analyzer`)
Spring Boot sits directly at the repository root for immediate Maven/IDE support:

```text
e:\AI-App-Analyzer\
├── pom.xml                  # Root Spring Boot project (Java 21 + Virtual Threads + Architecture Guard)
├── src\                     # Java backend source (controllers, services, entities, AgentBridge)
├── reports\                 # Architecture Guard verification reports (ratchet baseline)
├── data\                    # H2 database files (gitignored)
├── frontend\                # React + TypeScript + Vite + Tailwind web app
├── playwright-runner\       # Shared Playwright config, reporters, and templates
├── storage\runs\            # Evidence files per Jira ID / Run ID (gitignored)
├── docs\                    # Project documentation (REQUIREMENTS_AND_PLAN.md)
└── .agents\                 # Antigravity Manager & Subagent skills, rules, and prompts
```

### 5.2 Build & Architectural Verification (`pom.xml`)
Configure **Java 21** (`<java.version>21</java.version>`), enable virtual threads (`spring.threads.virtual.enabled=true`), and include the Architecture Guard plugin in `<build><plugins>`:

```xml
<plugin>
    <groupId>io.github.javatechgroup</groupId>
    <artifactId>architecture-guard-maven-plugin</artifactId>
    <version>1.0.7</version>
    <executions>
        <execution>
            <goals>
                <goal>check</goal>
            </goals>
        </execution>
    </executions>
    <configuration>
        <outputDirectory>${project.basedir}/reports</outputDirectory>
        <ratchet>true</ratchet>
    </configuration>
</plugin>
```

### 5.3 End-to-End Component Diagram

```mermaid
flowchart LR
    UI["React Web App (Vite + TS)"]
    SB["Spring Boot API + SSE + RBAC"]
    DB["H2 File DB (Dev) / Postgres (Prod)"]
    FS["Local Storage (Screenshots / Videos / Traces)"]
    JIRA["Jira REST API"]
    AGY["Local AI Manager Agent (Single Coordinator + Reporter)"]
    SUB["5 Subagents (TestGen / Backend / Frontend-PW / Security / RCA)"]
    PW["Playwright + Backend Test Runners"]
    REPO["Local Source Code Folder (No Git Commits)"]

    UI <-->|"REST + Live SSE"| SB
    SB <--> DB
    SB <--> FS
    SB <-->|"Encrypted Token"| JIRA
    SB -->|"Start / Re-verify (Java AgentBridge)"| AGY
    AGY -->|"Progress / Tests / Report / RCA Callbacks"| SB
    AGY --> SUB
    SUB --> PW
    PW -->|"Save .png / .webm / .zip / .log"| FS
    SUB <-->|"Read Code & Apply Approved Local Patch"| REPO
```

---

## 6. Database Schema Specification

1. **`users`**
   * `id` (PK), `name`, `email` (unique), `password_hash`, `role` (`ADMIN`, `MANAGER`, `QA_TESTER`, `UI_DEVELOPER`, `BACKEND_DEVELOPER`, `SECURITY_ENGINEER`), `department` (`ALL`, `QA`, `UI`, `DEV`, `SECURITY`), `manager_id` (nullable FK -> `users.id`), `active`, `created_at`
2. **`projects`**
   * `id` (PK), `name`, `jira_base_url`, `jira_email`, `jira_token_encrypted`, `local_repo_path`, `app_base_url`, `created_by` (FK -> `users.id`), `created_at`
3. **`test_runs`**
   * `id` (PK), `project_id` (FK), `jira_id`, `jira_title`, `jira_summary`, `local_repo_path`, `run_type` (`INITIAL`, `REVERIFY`), `parent_run_id` (nullable FK -> `test_runs.id`), `status`, `assigned_to_user_id` (nullable FK -> `users.id`), `assigned_department` (`QA`, `UI`, `DEV`, `SECURITY`), `pinned` (boolean), `callback_token_hash`, `triggered_by` (FK -> `users.id`), `started_at`, `finished_at`
4. **`test_cases`**
   * `id` (PK), `run_id` (FK), `code`, `category` (`BACKEND`, `FRONTEND`, `SECURITY`), `title`, `preconditions`, `steps_json`, `expected_result`, `selected` (boolean), `status` (`PENDING`, `RUNNING`, `PASSED`, `FAILED`, `SKIPPED`), `duration_ms`, `error_message`, `log_path`, `screenshot_path`, `video_path`, `trace_path`
5. **`run_events`**
   * `id` (PK), `run_id` (FK), `stage`, `status`, `message`, `created_at`
6. **`rca_plans`**
   * `id` (PK), `run_id` (FK), `requested_by` (FK -> `users.id`), `root_cause_summary`, `issue_category` (`APP_BUG`, `TEST_SCRIPT_BUG`, `ENV_CONFIG`), `proposed_diff`, `affected_files_json`, `approval_status` (`PENDING`, `APPROVED`, `REJECTED`), `approved_by` (nullable FK -> `users.id`), `rejection_reason`, `approved_at`, `executed_at`

---

## 7. API Contract

### 7.1 Auth & Hierarchy Management
* `POST /api/auth/login` — Authenticate and return JWT + user profile (`role`, `department`)
* `GET /api/auth/me` — Current user details
* `GET /api/admin/managers` · `POST /api/admin/managers` · `PUT /api/admin/managers/{id}` *(ADMIN only)*
* `GET /api/manager/team` · `POST /api/manager/team` · `PUT /api/manager/team/{id}` *(MANAGER only, restricted to Manager's `department`)*

### 7.2 Projects, Runs, RCA & Artifacts
* `GET /api/projects` · `POST /api/projects` · `PUT /api/projects/{id}` · `POST /api/projects/{id}/test-jira`
* `POST /api/runs` — Start run (`projectId`, `jiraId`, optional `localRepoPath`)
* `GET /api/runs` — Filter by `projectId`, `jiraId`, `assignedToMe`, `department`
* `GET /api/runs/{runId}` — Run details, test cases, timeline events, RCA plan
* `GET /api/runs/{runId}/stream` — SSE stream for real-time progress
* `POST /api/runs/{runId}/execute` — Confirm selected test case IDs and start Playwright execution
* `PATCH /api/runs/{runId}/assign` — Assign to a team member or escalate to a discipline Manager
* `PATCH /api/runs/{runId}/pin` — Pin/unpin run evidence from retention cleanup
* `POST /api/runs/{runId}/rca/request` — Generate/re-generate RCA
* `POST /api/rca/{planId}/approve` — Approve & execute fix locally + trigger re-verify run *(Engineers only)*
* `POST /api/rca/{planId}/reject` — Reject RCA plan with reason *(Engineers / Managers)*
* `GET /api/artifacts/{runId}/**` — Stream screenshots, `.webm` videos, traces, and logs

### 7.3 Internal Agent Callbacks (Per-Run Token Protected)
* `POST /api/internal/runs/{runId}/progress`
* `POST /api/internal/runs/{runId}/test-cases`
* `POST /api/internal/runs/{runId}/report`
* `POST /api/internal/runs/{runId}/rca`

---

## 8. Phased Implementation Plan & Acceptance Criteria

### Phase 1 — Foundation, User Hierarchy & Jira Setup
* **Deliverables:**
  * Root Spring Boot app (`pom.xml` + `src/`, **Java 21 + Virtual Threads**, `architecture-guard-maven-plugin:1.0.7`, H2 file DB, JWT auth, seeded demo accounts for all roles).
  * `ADMIN -> MANAGER -> Team` CRUD APIs and React management pages.
  * Project configuration CRUD + Jira REST client + "Test Jira Connection".
  * React Login, Project Setup, and "Start Run (Jira ID + Local Folder)" pages.
* **Done When:** Admin can create Managers, Managers can create department-scoped team members, users can save a project, enter a Jira ID, and persist/view fetched Jira details.

### Phase 2 — Live SSE Progress & Antigravity Test Generation
* **Deliverables:**
  * SSE endpoint (`/api/runs/{runId}/stream`) + internal callback endpoints + per-run token validation.
  * Java `AgentBridge` service + `.agents/` Manager & Test Case Generator subagent skills.
  * React Live Progress Timeline + Test Case Review/Selection screen (`BACKEND`, `FRONTEND`, `SECURITY`).
* **Done When:** Entering a Jira ID streams live progress into React and renders source-code-grounded test cases ready for selection.

### Phase 3 — Parallel Execution (Backend + Playwright) & Evidence Gallery
* **Deliverables:**
  * `playwright-runner/` configured for UI/Security screenshots, failure videos, and traces, plus Backend Execution Subagent capturing API/unit test logs into `storage/runs/{jiraId}/{runId}/`.
  * Backend, Frontend, and Security execution subagents + AI Manager report compilation wired to Spring Boot media streaming endpoint.
  * React Report Dashboard with inline screenshot viewer, HTML5 video player, backend log viewer, and Jira-grouped run history.
* **Done When:** Selected tests execute in parallel, passing screenshots and failure videos play inside the web app, and history persists across restarts.

### Phase 4 — RCA, Discipline Routing, Approved Local Fixes & Re-Verification
* **Deliverables:**
  * Assignment/escalation UI (`QA -> UI/Backend/Security Engineer` or `QA -> Discipline Manager -> Engineer`) with Jira Assignee auto-suggestion.
  * RCA Subagent + React diff viewer + Engineer-only Approve/Reject workflow.
  * Local-folder-only patch application (zero Git commits), automatic `REVERIFY` run, and **Before vs. After** comparison view.
  * Discipline Manager dashboards + scheduled retention cleanup for unpinned old media.
* **Done When:** A failed test goes from RCA -> Engineer approval -> local patch -> passing re-verification report with full evidence, leaving Git commits to the Engineer.

### Future (v2 Enhancements)
* Spring AI MCP Server wrapper (`@Tool` annotations) over the Spring Boot callback services.
* Optional one-click **"Post Verified Report & Summary to Jira"** comment sync.
* PostgreSQL production deployment profile & Docker Compose setup.
