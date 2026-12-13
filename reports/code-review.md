## 🛡️ ArchGuard Automated PR Code Review

> ### ⚠️ Verdict: APPROVED WITH COMMENTS
> **15 new advisory review note(s)** detected below failure threshold (`ERROR`). Review suggestions below.

### 📊 PR Health & Metric Summary

| Metric | Assessment / Count | Status |
| :--- | :--- | :--- |
| **PR Risk Rating** | `🔴 HIGH RISK` — High blast radius changes on core components with many downstream dependents. | ✅ Pass |
| **New Delta Findings** | `15` (0 Errors, 15 Warnings) | ⚠️ Advisory |
| **Quality Gate Threshold** | `ERROR` | ⚙️ Configured |

### 📋 Reviewer Quality & Robustness Checklist
- [x] **Layer Purity:** No direct Controller-to-Repository or layer bypassing (AG001, AG002)
- [x] **Modularity:** No circular class or package dependencies (AG004)
- [x] **API Security:** No direct JPA entity exposure in REST controllers (AG012)
- [x] **Credentials:** Zero hardcoded passwords, tokens, or private keys (AG013)
- [x] **Performance:** No eager JPA fetch or N+1 query Cartesian risks (AG014)
- [ ] **Validation:** All `@RequestBody` payload parameters annotated with `@Valid` (AG015)
- [x] **Pagination:** Collection endpoints return paginated `Page<T>` / `Slice<T>` (AG016)
- [ ] **Maintainability:** Classes adhere to Single Responsibility (< 7 injected dependencies) (AG017)
- [x] **Injection Defense:** No dynamic SQL/JPQL string concatenation (AG031)
- [x] **Cryptographic Strength:** Zero obsolete algorithms (MD5, SHA-1, DES, RC4, ECB mode) (AG032)
- [x] **CORS Governance:** No wildcard origins (*) with credentials enabled (AG033)

### 💥 Change Blast Radius & Coupling Assessment

| Modified Component | Downstream Callers (Fan-In) | Blast Radius Impact |
| :--- | :---: | :--- |
| `com.aianalyzer.service.AgentCallbackService` | `5` | 🔴 **High Impact** (5 classes depend on this) |
| `com.aianalyzer.service.TestRunQueryService` | `4` | 🟡 **Moderate Impact** (4 classes depend on this) |
| `com.aianalyzer.bridge.DemoAgentBridge` | `3` | 🟡 **Moderate Impact** (3 classes depend on this) |
| `com.aianalyzer.storage.ArtifactStorageService` | `3` | 🟡 **Moderate Impact** (3 classes depend on this) |
| `com.aianalyzer.service.RcaService` | `2` | 🟡 **Moderate Impact** (2 classes depend on this) |

<details><summary>🔍 <b>View 4 additional isolated / low blast radius component(s) (0–1 callers)</b></summary>

| Component | Callers | Impact |
| :--- | :---: | :--- |
| `com.aianalyzer.bridge.BackendExecutorRunner` | `1` | 🟢 Isolated (1 callers) |
| `com.aianalyzer.service.TestRunService` | `1` | 🟢 Isolated (1 callers) |
| `com.aianalyzer.controller.RcaController` | `0` | 🟢 Isolated (0 callers) |
| `com.aianalyzer.controller.TestRunController` | `0` | 🟢 Isolated (0 callers) |

</details>

### 🔍 Code Review Findings in New / Modified Code

#### 📄 `com.aianalyzer.bridge.BackendExecutorRunner` (2 findings)

- 🟡 **[AG008] Swallowed or Ignored Exception** (`WARNING`)
  - **Location:** Line `148` in `E:\AI-App-Analyzer\src\main\java\com\aianalyzer\bridge\BackendExecutorRunner.java`
  - **Issue:** Swallowed exception of type 'HttpClientErrorException' in method 'verifyInvalidLoginAndCacheControl'.
  - **Evidence:** `catch (HttpClientErrorException ex) { ... }`
  - 💡 **Suggested Fix:** Log the exception using a logger (e.g. log.error("Error", e)) or rethrow it as a custom runtime exception.

  <details><summary>🔍 <b>View Method / Code Snippet</b></summary>

```java
    145 |             appendHeaders(logBuilder, okRes.getHeaders());
    146 |             appendCurl(logBuilder, "POST", loginUrl, samplePayload);
    147 |             return "Expected HTTP 401 on invalid password login, but server accepted request";
 >  148 |         } catch (HttpClientErrorException ex) {
    149 |             appendHttpExchange(logBuilder, "POST", loginUrl, samplePayload, ex.getStatusCode().value());
    150 |             appendHeaders(logBuilder, ex.getResponseHeaders());
    151 |             logBuilder.append("Body: ").append(ex.getResponseBodyAsString()).append('\n');

```

  </details>

- 🟡 **[AG020] Code Readability & Clean Code Antipatterns** (`WARNING`)
  - **Location:** Line `174` in `E:\AI-App-Analyzer\src\main\java\com\aianalyzer\bridge\BackendExecutorRunner.java`
  - **Issue:** Class 'com.aianalyzer.bridge.BackendExecutorRunner': Long parameter list in 'appendHttpExchange' (>= 5 params).
  - **Evidence:** `Method has 5 parameters`
  - 💡 **Suggested Fix:** Encapsulate parameters into a Java 21 Record or Parameter Object (DTO).

  <details><summary>🔍 <b>View Method / Code Snippet</b></summary>

```java
private void appendHttpExchange(StringBuilder sb, String method, String url, String reqBody, int statusCode) {
    sb.append("\n=== HTTP REQUEST ===\n");
    sb.append(method).append(' ').append(url).append('\n');
    if (reqBody != null) {
        sb.append("Content-Type: application/json\nBody: ").append(reqBody).append('\n');
    }
    sb.append("\n=== HTTP RESPONSE ===\nStatus: HTTP ").append(statusCode).append('\n');
}
```

  </details>

#### 📄 `com.aianalyzer.controller.RcaController` (2 findings)

- 🟡 **[AG015] Missing @Valid on REST RequestBody** (`WARNING`)
  - **Location:** Line `65` in `E:\AI-App-Analyzer\src\main\java\com\aianalyzer\controller\RcaController.java`
  - **Issue:** REST endpoint 'com.aianalyzer.controller.RcaController.assignPlan()' accepts @RequestBody parameter 'request' (AssignRcaPlanRequest) without @Valid.
  - **Evidence:** `Unvalidated parameter: @RequestBody AssignRcaPlanRequest request`
  - 💡 **Suggested Fix:** Add @Valid (jakarta.validation.Valid) or @Validated to the @RequestBody parameter to trigger bean validation.

  <details><summary>🔍 <b>View Method / Code Snippet</b></summary>

```java
     62 |             @AuthenticationPrincipal AuthenticatedUser currentUser,
     63 |             @PathVariable Long runId,
     64 |             @PathVariable Long planId,
 >   65 |             @RequestBody AssignRcaPlanRequest request
     66 |     ) {
     67 |         return rcaOrchestratorService.assignPlan(currentUser, runId, planId, request);
     68 |     }

```

  </details>

- 🟡 **[AG015] Missing @Valid on REST RequestBody** (`WARNING`)
  - **Location:** Line `76` in `E:\AI-App-Analyzer\src\main\java\com\aianalyzer\controller\RcaController.java`
  - **Issue:** REST endpoint 'com.aianalyzer.controller.RcaController.assignTestCase()' accepts @RequestBody parameter 'request' (AssignTestCaseRequest) without @Valid.
  - **Evidence:** `Unvalidated parameter: @RequestBody AssignTestCaseRequest request`
  - 💡 **Suggested Fix:** Add @Valid (jakarta.validation.Valid) or @Validated to the @RequestBody parameter to trigger bean validation.

  <details><summary>🔍 <b>View Method / Code Snippet</b></summary>

```java
     73 |             @AuthenticationPrincipal AuthenticatedUser currentUser,
     74 |             @PathVariable Long runId,
     75 |             @PathVariable Long testCaseId,
 >   76 |             @RequestBody AssignTestCaseRequest request
     77 |     ) {
     78 |         return rcaOrchestratorService.assignTestCase(currentUser, runId, testCaseId, request);
     79 |     }

```

  </details>

#### 📄 `com.aianalyzer.controller.TestRunController` (3 findings)

- 🟡 **[AG015] Missing @Valid on REST RequestBody** (`WARNING`)
  - **Location:** Line `133` in `E:\AI-App-Analyzer\src\main\java\com\aianalyzer\controller\TestRunController.java`
  - **Issue:** REST endpoint 'com.aianalyzer.controller.TestRunController.assignRun()' accepts @RequestBody parameter 'request' (AssignRunRequest) without @Valid.
  - **Evidence:** `Unvalidated parameter: @RequestBody AssignRunRequest request`
  - 💡 **Suggested Fix:** Add @Valid (jakarta.validation.Valid) or @Validated to the @RequestBody parameter to trigger bean validation.

  <details><summary>🔍 <b>View Method / Code Snippet</b></summary>

```java
    130 |     @PreAuthorize("hasAnyRole('MANAGER', 'QA_TESTER', 'UI_DEVELOPER', 'BACKEND_DEVELOPER', 'SECURITY_ENGINEER')")
    131 |     public RunDetailResponse assignRun(
    132 |             @PathVariable Long runId,
 >  133 |             @RequestBody AssignRunRequest request
    134 |     ) {
    135 |         return runOrchestratorService.assignRun(runId, request);
    136 |     }

```

  </details>

- 🟡 **[AG015] Missing @Valid on REST RequestBody** (`WARNING`)
  - **Location:** Line `141` in `E:\AI-App-Analyzer\src\main\java\com\aianalyzer\controller\TestRunController.java`
  - **Issue:** REST endpoint 'com.aianalyzer.controller.TestRunController.pinRun()' accepts @RequestBody parameter 'request' (PinRunRequest) without @Valid.
  - **Evidence:** `Unvalidated parameter: @RequestBody PinRunRequest request`
  - 💡 **Suggested Fix:** Add @Valid (jakarta.validation.Valid) or @Validated to the @RequestBody parameter to trigger bean validation.

  <details><summary>🔍 <b>View Method / Code Snippet</b></summary>

```java
    138 |     @PatchMapping("/{runId}/pin")
    139 |     public RunDetailResponse pinRun(
    140 |             @PathVariable Long runId,
 >  141 |             @RequestBody PinRunRequest request
    142 |     ) {
    143 |         return runOrchestratorService.setPinned(runId, request);
    144 |     }

```

  </details>

- 🟡 **[AG015] Missing @Valid on REST RequestBody** (`WARNING`)
  - **Location:** Line `151` in `E:\AI-App-Analyzer\src\main\java\com\aianalyzer\controller\TestRunController.java`
  - **Issue:** REST endpoint 'com.aianalyzer.controller.TestRunController.closeRun()' accepts @RequestBody parameter 'request' (CloseRunRequest) without @Valid.
  - **Evidence:** `Unvalidated parameter: @RequestBody CloseRunRequest request`
  - 💡 **Suggested Fix:** Add @Valid (jakarta.validation.Valid) or @Validated to the @RequestBody parameter to trigger bean validation.

  <details><summary>🔍 <b>View Method / Code Snippet</b></summary>

```java
    148 |     public RunDetailResponse closeRun(
    149 |             @AuthenticationPrincipal AuthenticatedUser currentUser,
    150 |             @PathVariable Long runId,
 >  151 |             @RequestBody(required = false) CloseRunRequest request
    152 |     ) {
    153 |         return runOrchestratorService.closeRun(currentUser, runId, request);
    154 |     }

```

  </details>

#### 📄 `com.aianalyzer.service.AgentCallbackService` (1 findings)

- 🟡 **[AG017] Injected Dependency Bloat / God Class** (`WARNING`)
  - **Location:** Line `45` in `E:\AI-App-Analyzer\src\main\java\com\aianalyzer\service\AgentCallbackService.java`
  - **Issue:** Class 'com.aianalyzer.service.AgentCallbackService' injects 7 dependencies (threshold is 7).
  - **Evidence:** `Injected dependency count: 7 fields`
  - 💡 **Suggested Fix:** Refactor into smaller, highly cohesive domain services or use Facade / Strategy patterns to reduce collaborator count.

  <details><summary>🔍 <b>View Method / Code Snippet</b></summary>

```java
     42 | import org.springframework.transaction.annotation.Transactional;
     43 | 
     44 | @Service
 >   45 | public class AgentCallbackService implements AgentCallbackSink {
     46 | 
     47 |     private static final Logger log = LoggerFactory.getLogger(AgentCallbackService.class);
     48 | 

```

  </details>

#### 📄 `com.aianalyzer.service.RcaService` (1 findings)

- 🟡 **[AG017] Injected Dependency Bloat / God Class** (`WARNING`)
  - **Location:** Line `41` in `E:\AI-App-Analyzer\src\main\java\com\aianalyzer\service\RcaService.java`
  - **Issue:** Class 'com.aianalyzer.service.RcaService' injects 7 dependencies (threshold is 7).
  - **Evidence:** `Injected dependency count: 7 fields`
  - 💡 **Suggested Fix:** Refactor into smaller, highly cohesive domain services or use Facade / Strategy patterns to reduce collaborator count.

  <details><summary>🔍 <b>View Method / Code Snippet</b></summary>

```java
     38 | import org.springframework.transaction.annotation.Transactional;
     39 | 
     40 | @Service
 >   41 | public class RcaService {
     42 | 
     43 |     private static final Logger log = LoggerFactory.getLogger(RcaService.class);
     44 | 

```

  </details>

#### 📄 `com.aianalyzer.service.TestRunQueryService` (3 findings)

- 🟡 **[AG017] Injected Dependency Bloat / God Class** (`WARNING`)
  - **Location:** Line `47` in `E:\AI-App-Analyzer\src\main\java\com\aianalyzer\service\TestRunQueryService.java`
  - **Issue:** Class 'com.aianalyzer.service.TestRunQueryService' injects 7 dependencies (threshold is 7).
  - **Evidence:** `Injected dependency count: 7 fields`
  - 💡 **Suggested Fix:** Refactor into smaller, highly cohesive domain services or use Facade / Strategy patterns to reduce collaborator count.

  <details><summary>🔍 <b>View Method / Code Snippet</b></summary>

```java
     44 | import org.springframework.transaction.annotation.Transactional;
     45 | 
     46 | @Service
 >   47 | public class TestRunQueryService {
     48 | 
     49 |     private static final Logger log = LoggerFactory.getLogger(TestRunQueryService.class);
     50 | 

```

  </details>

- 🟡 **[AG020] Code Readability & Clean Code Antipatterns** (`WARNING`)
  - **Location:** Line `456` in `E:\AI-App-Analyzer\src\main\java\com\aianalyzer\service\TestRunQueryService.java`
  - **Issue:** Class 'com.aianalyzer.service.TestRunQueryService': Long parameter list in 'computeRollup' (>= 5 params).
  - **Evidence:** `Method has 5 parameters`
  - 💡 **Suggested Fix:** Encapsulate parameters into a Java 21 Record or Parameter Object (DTO).

  <details><summary>🔍 <b>View Method / Code Snippet</b></summary>

```java
private RunFixRollup computeRollup(TestRun parentRun, List<TestCase> parentCases, List<TestRun> children, List<RcaPlan> plans, Map<Long, List<TestCase>> casesByRunId) {
    int passed = 0;
    int failed = 0;
    for (TestRun child : children) {
        if (child.getStatus() == RunStatus.COMPLETED && child.getFailedCount() == 0) {
            passed++;
        } else if (child.getFailedCount() > 0 || child.getStatus() == RunStatus.FAILED || child.getStatus() == RunStatus.REPORT_READY) {
            failed++;
        }
    }
    int pending = (int) plans.stream().filter(p -> p.getApprovalStatus() == ApprovalStatus.PENDING).count();
    Set<String> failedCodes = parentCases.stream().filter(tc -> tc.getStatus() == TestCaseStatus.FAILED).map(tc -> tc.getCode().trim().toUpperCase()).collect(Collectors.toSet());
    Map<String, TestCaseStatus> latestReverifyByCode = new HashMap<>();
    children.stream().sorted((a, b) -> Long.compare(b.getId(), a.getId())).forEach(child -> {
        if (child.getStatus() != RunStatus.COMPLETED && child.getStatus() != RunStatus.FAILED && child.getStatus() != RunStatus.REPORT_READY) {
            return;
        }
        for (TestCase ctc : casesByRunId.getOrDefault(child.getId(), List.of())) {
            String code = ctc.getCode().trim().toUpperCase();
            latestReverifyByCode.putIfAbsent(code, ctc.getStatus());
        }
    });
    int fixedFailedCases;
    int openFailedCases;
    if (!failedCodes.isEmpty()) {
    // ... [truncated: 33 lines total]
```

  </details>

- 🟡 **[AG020] Code Readability & Clean Code Antipatterns** (`WARNING`)
  - **Location:** Line `532` in `E:\AI-App-Analyzer\src\main\java\com\aianalyzer\service\TestRunQueryService.java`
  - **Issue:** Class 'com.aianalyzer.service.TestRunQueryService': Long parameter list in 'toSummary' (>= 5 params).
  - **Evidence:** `Method has 5 parameters`
  - 💡 **Suggested Fix:** Encapsulate parameters into a Java 21 Record or Parameter Object (DTO).

  <details><summary>🔍 <b>View Method / Code Snippet</b></summary>

```java
private RunSummaryResponse toSummary(TestRun run, String projectName, User assignee, User closedBy, StoryStats stats) {
    return new RunSummaryResponse(run.getId(), run.getProjectId(), projectName, run.getJiraId(), run.getJiraTitle(), run.getLocalRepoPath(), run.getRunType(), run.getParentRunId(), run.getStatus(), run.getTotalCount(), run.getPassedCount(), run.getFailedCount(), run.getSkippedCount(), run.getAssignedToUserId(), assignee != null ? assignee.getName() : null, assignee != null ? assignee.getEmail() : null, run.getAssignedDepartment(), run.isPinned(), run.getTriggeredBy(), run.getStartedAt(), run.getFinishedAt(), run.getClosedByUserId(), closedBy != null ? closedBy.getName() : null, run.getClosedAt(), run.getCloseNote(), stats.attemptCount(), stats.fixRollup());
}
```

  </details>

#### 📄 `com.aianalyzer.service.TestRunService` (1 findings)

- 🟡 **[AG017] Injected Dependency Bloat / God Class** (`WARNING`)
  - **Location:** Line `39` in `E:\AI-App-Analyzer\src\main\java\com\aianalyzer\service\TestRunService.java`
  - **Issue:** Class 'com.aianalyzer.service.TestRunService' injects 7 dependencies (threshold is 7).
  - **Evidence:** `Injected dependency count: 7 fields`
  - 💡 **Suggested Fix:** Refactor into smaller, highly cohesive domain services or use Facade / Strategy patterns to reduce collaborator count.

  <details><summary>🔍 <b>View Method / Code Snippet</b></summary>

```java
     36 | import org.springframework.transaction.annotation.Transactional;
     37 | 
     38 | @Service
 >   39 | public class TestRunService {
     40 | 
     41 |     public record CreatedRunHandle(
     42 |             Long runId,

```

  </details>

#### 📄 `com.aianalyzer.bridge.DemoAgentBridge` (1 findings)

- 🟡 **[AG020] Code Readability & Clean Code Antipatterns** (`WARNING`)
  - **Location:** Line `29` in `E:\AI-App-Analyzer\src\main\java\com\aianalyzer\bridge\DemoAgentBridge.java`
  - **Issue:** Class 'com.aianalyzer.bridge.DemoAgentBridge': Excessive method count in class (> 25 methods).
  - **Evidence:** `Class contains 27 methods`
  - 💡 **Suggested Fix:** Split class into smaller cohesive services (e.g. Command vs Query handlers).

  <details><summary>🔍 <b>View Method / Code Snippet</b></summary>

```java
     26 | import org.springframework.stereotype.Component;
     27 | 
     28 | @Component
 >   29 | public class DemoAgentBridge implements AgentBridge {
     30 | 
     31 |     private static final Logger log = LoggerFactory.getLogger(DemoAgentBridge.class);
     32 | 

```

  </details>

#### 📄 `com.aianalyzer.storage.ArtifactStorageService` (1 findings)

- 🟡 **[AG020] Code Readability & Clean Code Antipatterns** (`WARNING`)
  - **Location:** Line `40` in `E:\AI-App-Analyzer\src\main\java\com\aianalyzer\storage\ArtifactStorageService.java`
  - **Issue:** Class 'com.aianalyzer.storage.ArtifactStorageService': Long parameter list in 'writeTextArtifact' (>= 5 params).
  - **Evidence:** `Method has 5 parameters`
  - 💡 **Suggested Fix:** Encapsulate parameters into a Java 21 Record or Parameter Object (DTO).

  <details><summary>🔍 <b>View Method / Code Snippet</b></summary>

```java
public String writeTextArtifact(String jiraId, Long runId, String subFolder, String fileName, String content) {
    Path dir = ensureRunDir(jiraId, runId, subFolder);
    Path target = dir.resolve(sanitizeSegment(fileName)).normalize();
    if (!target.startsWith(dir)) {
        throw new ForbiddenException("Invalid artifact file name");
    }
    try {
        Files.writeString(target, content, StandardCharsets.UTF_8);
        return runsRoot.relativize(target).toString().replace('\\', '/');
    } catch (IOException ex) {
        throw new IllegalStateException("Failed writing artifact file " + target, ex);
    }
}
```

  </details>

---
*Automated Code Review generated by [ArchGuard](https://github.com/javatechgroup/archGaurdDocs)*
