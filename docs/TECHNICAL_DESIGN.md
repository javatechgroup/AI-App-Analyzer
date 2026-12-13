# AI-App-Analyzer — Technical Design Document (Developer Blueprint)

**Companion Doc:** [REQUIREMENTS_AND_PLAN.md](./REQUIREMENTS_AND_PLAN.md)  
**Target Workspace:** `e:\AI-App-Analyzer`  
**Backend:** Java 21 · Spring Boot 3.4+ (Virtual Threads enabled) · Maven (Root Project) · H2 File DB (Dev) / PostgreSQL (Prod)  
**Frontend:** React 19 (`19.3.x`) · TypeScript · Vite · Tailwind CSS (Node 22+)  
**Test Execution:** Backend Runner (JUnit/Maven/API) + Playwright (`playwright-runner/`) · Local Antigravity (1 AI Manager + 5 Subagents)

---

## 1. Root Maven Configuration & Architectural Verification

Spring Boot lives at `e:\AI-App-Analyzer\pom.xml`.

### 1.1 Key Maven Properties & Dependencies
* `<java.version>21</java.version>`
* `spring-boot-starter-web`
* `spring-boot-starter-security`
* `spring-boot-starter-data-jpa`
* `spring-boot-starter-validation`
* `org.flywaydb:flyway-core` (plus `flyway-database-postgresql` for prod)
* `com.h2database:h2` (dev runtime) & `org.postgresql:postgresql` (prod runtime)
* `io.jsonwebtoken:jjwt-api` / `jjwt-impl` / `jjwt-jackson` (JWT authentication)
* `spring-boot-starter-test` & `spring-security-test`

### 1.2 Architecture Guard Maven Plugin
Included inside `<build><plugins>` in `e:\AI-App-Analyzer\pom.xml`:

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

---

## 2. Spring Boot Package Architecture

Keep strict one-way layering (`controller -> service -> repository -> domain`) with zero circular dependencies and DTO boundaries at all REST controllers:

```text
src/main/java/com/aianalyzer/
├── AiAppAnalyzerApplication.java
├── config/                  # Virtual threads executor, CORS, Jackson, SecurityProperties, StorageProperties
├── security/                # JwtTokenProvider, JwtAuthFilter, SecurityConfig, PerRunCallbackAuthFilter, CryptoService (AES-GCM)
├── domain/                  # JPA Entities & Enums (User, Project, TestRun, TestCase, RunEvent, RcaPlan, Role, Department, RunStatus)
├── repository/              # Spring Data JPA interfaces (UserRepository, ProjectRepository, TestRunRepository, ...)
├── dto/                     # Request/Response Java records (AuthDto, UserDto, ProjectDto, RunDto, CallbackDto, RcaDto)
├── jira/                    # JiraClient (RestClient), JiraIssuePayload
├── bridge/                  # AgentBridge interface, AntigravityBridgeImpl (Virtual Thread async), AgentPromptBuilder
├── storage/                 # ArtifactStorageService (path-safe read/write under storage/runs/{jiraId}/{runId}/), RetentionCleanupJob
├── service/                 # UserHierarchyService, ProjectService, TestRunService, SseEmitterRegistry, RcaService, DevDataSeeder
├── controller/              # AuthController, AdminController, ManagerController, ProjectController, TestRunController, RcaController, ArtifactController, InternalAgentCallbackController
└── exception/               # GlobalExceptionHandler (ProblemDetail / clean JSON errors), DomainException classes
```

### Layering & ArchGuard Rules
1. `controller` depends **only** on `service`, `dto`, and `security` (never directly on `repository` or expose JPA `domain` entities in HTTP responses).
2. `service` depends on `repository`, `domain`, `dto`, `jira`, `bridge`, `storage`, and `security` (`CryptoService`) — no circular service dependencies.
3. `repository` depends only on `domain`.
4. `bridge` and `jira` have zero dependencies on `controller` or `repository`.
5. **Constructor injection only** (no `@Autowired` field injection), `@Valid` on request DTOs, and centralized error responses via `@RestControllerAdvice` (`GlobalExceptionHandler`).
6. Every Spring Boot change must pass `io.github.javatechgroup:architecture-guard-maven-plugin:1.0.7` (`mvn verify` / `check` goal -> `reports/`).

---

## 3. Spring Boot Configuration (`application.yml` & `application-dev.yml`)

### `src/main/resources/application.yml`
```yaml
spring:
  application:
    name: ai-app-analyzer
  profiles:
    default: dev
  threads:
    virtual:
      enabled: true
  jpa:
    open-in-view: false
    hibernate:
      ddl-auto: validate
  flyway:
    enabled: true
    locations: classpath:db/migration

app:
  storage:
    runs-dir: ./storage/runs
    retention-days: 14
  security:
    jwt-secret: ${APP_JWT_SECRET:dev-only-change-this-32-byte-minimum-jwt-secret-key}
    jwt-expiration-ms: 86400000
    encryption-key-base64: ${APP_ENCRYPTION_KEY:MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=}
  agent-bridge:
    mode: ${AGENT_BRIDGE_MODE:antigravity-http} # antigravity-http | agy-cli | mock
    callback-base-url: ${APP_CALLBACK_BASE_URL:http://localhost:8080}
    antigravity-ls-address: ${ANTIGRAVITY_LS_ADDRESS:}
    antigravity-csrf-token: ${ANTIGRAVITY_CSRF_TOKEN:}
```

### `src/main/resources/application-dev.yml`
```yaml
spring:
  datasource:
    url: jdbc:h2:file:${APP_H2_DB_FILE:E:/ai-analyzedb/analyzerdb};MODE=PostgreSQL;DB_CLOSE_ON_EXIT=FALSE
    driver-class-name: org.h2.Driver
    username: sa
    password:
  h2:
    console:
      enabled: true
      path: /h2-console
```

*`MODE=PostgreSQL` in H2 keeps SQL syntax and Flyway migrations compatible with PostgreSQL in production.*

---

## 4. Database Schema DDL (`src/main/resources/db/migration/V1__init.sql`)

```sql
CREATE TABLE users (
    id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    name VARCHAR(120) NOT NULL,
    email VARCHAR(180) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(30) NOT NULL,
    department VARCHAR(20) NOT NULL,
    manager_id BIGINT NULL,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_users_manager FOREIGN KEY (manager_id) REFERENCES users (id)
);

CREATE TABLE projects (
    id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    name VARCHAR(150) NOT NULL UNIQUE,
    jira_base_url VARCHAR(255) NOT NULL,
    jira_email VARCHAR(180) NOT NULL,
    jira_token_encrypted TEXT NOT NULL,
    local_repo_path VARCHAR(500) NOT NULL,
    app_base_url VARCHAR(255) NOT NULL,
    created_by BIGINT NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_projects_creator FOREIGN KEY (created_by) REFERENCES users (id)
);

CREATE TABLE test_runs (
    id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    project_id BIGINT NOT NULL,
    jira_id VARCHAR(40) NOT NULL,
    jira_title VARCHAR(500),
    jira_description TEXT,
    local_repo_path VARCHAR(500) NOT NULL,
    run_type VARCHAR(20) NOT NULL,
    parent_run_id BIGINT NULL,
    status VARCHAR(30) NOT NULL,
    ai_summary TEXT,
    total_count INT NOT NULL DEFAULT 0,
    passed_count INT NOT NULL DEFAULT 0,
    failed_count INT NOT NULL DEFAULT 0,
    skipped_count INT NOT NULL DEFAULT 0,
    assigned_to_user_id BIGINT NULL,
    assigned_department VARCHAR(20),
    pinned BOOLEAN NOT NULL DEFAULT FALSE,
    callback_token_hash VARCHAR(255),
    triggered_by BIGINT NOT NULL,
    started_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    finished_at TIMESTAMP NULL,
    CONSTRAINT fk_runs_project FOREIGN KEY (project_id) REFERENCES projects (id),
    CONSTRAINT fk_runs_parent FOREIGN KEY (parent_run_id) REFERENCES test_runs (id),
    CONSTRAINT fk_runs_assignee FOREIGN KEY (assigned_to_user_id) REFERENCES users (id),
    CONSTRAINT fk_runs_trigger FOREIGN KEY (triggered_by) REFERENCES users (id)
);

CREATE INDEX idx_test_runs_jira_id ON test_runs (jira_id);
CREATE INDEX idx_test_runs_assignee ON test_runs (assigned_to_user_id);

CREATE TABLE test_cases (
    id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    run_id BIGINT NOT NULL,
    code VARCHAR(30) NOT NULL,
    category VARCHAR(20) NOT NULL,
    title VARCHAR(300) NOT NULL,
    preconditions TEXT,
    steps_json TEXT NOT NULL,
    expected_result TEXT NOT NULL,
    selected BOOLEAN NOT NULL DEFAULT TRUE,
    status VARCHAR(20) NOT NULL,
    duration_ms BIGINT,
    error_message TEXT,
    log_path VARCHAR(500),
    screenshot_path VARCHAR(500),
    video_path VARCHAR(500),
    trace_path VARCHAR(500),
    CONSTRAINT fk_cases_run FOREIGN KEY (run_id) REFERENCES test_runs (id)
);

CREATE INDEX idx_test_cases_run_id ON test_cases (run_id);

CREATE TABLE run_events (
    id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    run_id BIGINT NOT NULL,
    stage VARCHAR(40) NOT NULL,
    status VARCHAR(20) NOT NULL,
    message VARCHAR(1000) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_events_run FOREIGN KEY (run_id) REFERENCES test_runs (id)
);

CREATE INDEX idx_run_events_run_id ON run_events (run_id);

CREATE TABLE rca_plans (
    id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    run_id BIGINT NOT NULL,
    requested_by BIGINT NOT NULL,
    root_cause_summary TEXT NOT NULL,
    issue_category VARCHAR(30) NOT NULL,
    proposed_diff TEXT NOT NULL,
    affected_files_json TEXT NOT NULL,
    approval_status VARCHAR(20) NOT NULL,
    approved_by BIGINT NULL,
    rejection_reason TEXT,
    approved_at TIMESTAMP NULL,
    executed_at TIMESTAMP NULL,
    CONSTRAINT fk_rca_run FOREIGN KEY (run_id) REFERENCES test_runs (id),
    CONSTRAINT fk_rca_requester FOREIGN KEY (requested_by) REFERENCES users (id),
    CONSTRAINT fk_rca_approver FOREIGN KEY (approved_by) REFERENCES users (id)
);
```

### Dev Profile Seed Accounts (`DevDataSeeder`)
Seeded on startup only when `dev` profile is active and `users` is empty:
* `admin@local` (`ADMIN`, `ALL`)
* `qa.mgr@local` (`MANAGER`, `QA`), `ui.mgr@local` (`MANAGER`, `UI`), `dev.mgr@local` (`MANAGER`, `DEV`), `sec.mgr@local` (`MANAGER`, `SECURITY`)
* `qa@local` (`QA_TESTER`, `QA`), `ui.dev@local` (`UI_DEVELOPER`, `UI`), `be.dev@local` (`BACKEND_DEVELOPER`, `DEV`), `sec.eng@local` (`SECURITY_ENGINEER`, `SECURITY`)

---

## 5. JSON Payload & SSE Contracts

### 5.1 Hierarchy Enforcement Rules (`UserHierarchyService`)
* `POST /api/admin/managers` (`ROLE_ADMIN` only):
  * Input: `{ "name": "...", "email": "...", "password": "...", "department": "QA|UI|DEV|SECURITY" }`
  * Always sets `role = MANAGER`, `manager_id = null`.
* `POST /api/manager/team` (`ROLE_MANAGER` only):
  * Input: `{ "name": "...", "email": "...", "password": "..." }`
  * Automatically derives `department = currentManager.department` and `role`:
    * `QA` -> `QA_TESTER`
    * `UI` -> `UI_DEVELOPER`
    * `DEV` -> `BACKEND_DEVELOPER`
    * `SECURITY` -> `SECURITY_ENGINEER`
  * Sets `manager_id = currentManager.id`.
  * Updates (`PUT /api/manager/team/{id}`) verify `targetUser.department == currentManager.department`.

### 5.2 Start Run (`POST /api/runs`)
```json
{
  "projectId": 1,
  "jiraId": "PROJ-142",
  "localRepoPathOverride": "E:\\projects\\checkout-app"
}
```
Spring Boot validates that `localRepoPath` exists on disk, fetches Jira details via `JiraClient`, generates a random 32-byte callback token (`SHA-256` hash saved in `test_runs.callback_token_hash`), and launches `AgentBridge.startAnalysis(...)` on a **Virtual Thread**.

### 5.3 Live SSE Stream (`GET /api/runs/{runId}/stream`)
Event names pushed over `SseEmitter`:
* `progress` -> `{ "stage": "GENERATING_TESTS", "status": "IN_PROGRESS", "message": "Analyzing CheckoutController.java...", "timestamp": "2026-12-12T14:30:05Z" }`
* `test-cases-ready` -> `{ "runId": 10, "count": 8 }`
* `report-ready` -> `{ "runId": 10, "passed": 6, "failed": 2, "skipped": 0 }`
* `rca-ready` -> `{ "runId": 10, "planId": 3 }`

### 5.4 Internal Agent Callbacks (`X-Run-Callback-Token: <token>`)

1. **`POST /api/internal/runs/{runId}/progress`**
   ```json
   { "stage": "RUNNING_FRONTEND", "status": "IN_PROGRESS", "message": "Executing TC-FE-02 in Chromium..." }
   ```
2. **`POST /api/internal/runs/{runId}/test-cases`**
   ```json
   {
     "testCases": [
       {
         "code": "TC-BE-01",
         "category": "BACKEND",
         "title": "POST /api/orders rejects negative quantity",
         "preconditions": "Valid user JWT",
         "steps": ["Send POST /api/orders with quantity=-1", "Verify HTTP 400"],
         "expectedResult": "400 Bad Request with validation message"
       }
     ]
   }
   ```
3. **`POST /api/internal/runs/{runId}/report`**
   ```json
   {
     "aiSummary": "6 of 8 tests passed. Checkout submission fails with HTTP 400 due to field name mismatch.",
     "results": [
       {
         "code": "TC-FE-01",
         "status": "FAILED",
         "durationMs": 4210,
         "errorMessage": "Expected 201 Created, received 400 Bad Request",
         "logPath": "PROJ-142/10/logs/TC-FE-01.log",
         "screenshotPath": "PROJ-142/10/screenshots/TC-FE-01-fail.png",
         "videoPath": "PROJ-142/10/videos/TC-FE-01.webm",
         "tracePath": "PROJ-142/10/traces/TC-FE-01.zip"
       }
     ]
   }
   ```
4. **`POST /api/internal/runs/{runId}/rca`**
   ```json
   {
     "rootCauseSummary": "Frontend sends user_id while OrderController expects userId.",
     "issueCategory": "APP_BUG",
     "affectedFiles": ["frontend/src/api/orders.ts"],
     "proposedDiff": "--- a/frontend/src/api/orders.ts\n+++ b/frontend/src/api/orders.ts\n- user_id: id\n+ userId: id"
   }
   ```

---

## 6. Java `AgentBridge` & Antigravity Integration

### 6.1 `AgentBridge` Abstraction
```java
public interface AgentBridge {
    void startAnalysis(RunContext context);
    void executeSelectedTests(RunContext context, List<TestCase> selectedTests);
    void requestRca(RunContext context, List<TestCase> failedTests);
    void applyApprovedFixAndReverify(RunContext context, RcaPlan approvedPlan, List<TestCase> testsToReverify);
}
```
* **Virtual Thread Execution:** `TestRunService` invokes `AgentBridge` asynchronously via Spring Boot's virtual-thread `ApplicationTaskExecutor`.
* **Bridge Implementations:**
  1. `AntigravityHttpBridge`: Calls local Antigravity `ConversationService` (`POST http://{ANTIGRAVITY_LS_ADDRESS}/product.v1.ConversationService/CreateConversation` with `x-antigravity-csrf-token`), passing the Manager Agent prompt, Jira content, `localRepoPath`, `appBaseUrl`, and callback URL/token.
  2. `AgyCliBridge`: Spawns `agy` via Java `ProcessBuilder` if running via CLI.
  3. `MockAgentBridge` *(helpful for Phase 1/UI unit testing without LLM calls)*: Simulates callbacks locally to test React SSE + media rendering.

### 6.2 `.agents/` Workspace Structure
```text
.agents/
├── AGENTS.md                        # Global safety rules (no git commit/push, no destructive security attacks, always report callbacks)
└── skills/
    ├── manager-orchestrator/SKILL.md
    ├── testcase-generator/SKILL.md
    ├── backend-executor/SKILL.md
    ├── frontend-playwright-executor/SKILL.md
    ├── security-executor/SKILL.md
    └── rca-resolver/SKILL.md
```

---

## 7. Playwright Runner (`playwright-runner/`)

* **`playwright-runner/playwright.config.ts`** key settings:
  * `use.baseURL = process.env.TARGET_APP_URL`
  * `use.screenshot = 'on'` (captures passing & failing proof)
  * `use.video = 'on'` (or `'retain-on-failure'` for failures + `'on'` when full video proof is desired; store `.webm` into `storage/runs/{jiraId}/{runId}/videos/`)
  * `use.trace = 'retain-on-failure'`
  * `reporter = [['json', { outputFile: process.env.PW_JSON_REPORT }]]`
* **Artifact Path Security (`ArtifactController`):**
  * `GET /api/artifacts/{runId}/**` resolves requested paths against canonical `storage/runs/` root and rejects any `..` path traversal (`HttpStatus.FORBIDDEN`).
  * Supports HTTP `Range` requests via Spring `ResourceRegion` / `FileSystemResource` so `.webm` videos seek smoothly in HTML5 `<video>` tags.

---

## 8. React Frontend Architecture (`frontend/src/`)

### 8.1 Route Map
| Route | Allowed Roles | Purpose |
| :--- | :--- | :--- |
| `/login` | Public | Email/password login + dev role hint |
| `/admin/managers` | `ADMIN` | Create/modify/deactivate `QA`, `UI`, `DEV`, `SECURITY` Managers |
| `/manager/team` | `MANAGER` | Create/modify team members in Manager's own department |
| `/projects` | `ADMIN`, `MANAGER`, Team | Setup Project (Jira token + test connection, Local Folder Path, App URL) |
| `/runs/new` | `MANAGER`, Team | Select Project, confirm/edit Local Folder Path, enter Jira ID, start run |
| `/runs` | All authenticated | Execution history grouped by Jira ID + "Assigned to Me" & Department filters |
| `/runs/:runId` | All authenticated | Live SSE timeline, Test Case selection checkboxes, Report & Screenshot/Video/Log gallery, Assign/Escalate, RCA & Engineer Approve/Reject diff viewer, Before vs. After comparison |

### 8.2 Key Hooks & Components
* `useRunStream(runId)` — Manages browser `EventSource` connected to `/api/runs/{runId}/stream` with automatic cleanup and state sync.
* `AuthContext` — Decodes JWT `role` and `department` to conditionally render navigation links and action buttons (e.g., **Approve & Execute Plan** rendered only for `UI_DEVELOPER`, `BACKEND_DEVELOPER`, `SECURITY_ENGINEER`).

---

## 9. Security & Build Verification Checklist
1. **Encrypt Jira tokens** using `CryptoService` (`AES/GCM/NoPadding`) before persisting to `projects.jira_token_encrypted`.
2. **Never pass Jira tokens** into `AgentPromptBuilder` or `run_events`.
3. **Verify `mvn test`** runs `architecture-guard-maven-plugin:1.0.7` (`check` goal) and outputs clean reports into `reports/` with `ratchet=true`.
4. **Add `.gitignore` entries** for `target/`, `data/`, `storage/`, `frontend/node_modules/`, `playwright-runner/node_modules/`, and `frontend/dist/`.
