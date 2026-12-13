package com.aianalyzer.bridge;

import com.aianalyzer.bridge.LocalRepoScanner.RepoDiscovery;
import com.aianalyzer.bridge.RunExecutionCommand.SelectedTestItem;
import com.aianalyzer.bridge.RunRcaCommand.FailedTestItem;
import com.aianalyzer.domain.Department;
import com.aianalyzer.domain.IssueCategory;
import com.aianalyzer.domain.TestCaseStatus;
import com.aianalyzer.domain.TestCategory;
import com.aianalyzer.dto.CallbackDto.ExecutionResultItem;
import com.aianalyzer.dto.CallbackDto.GeneratedTestCaseItem;
import com.aianalyzer.dto.CallbackDto.ProgressCallbackRequest;
import com.aianalyzer.dto.CallbackDto.RcaBatchCallbackRequest;
import com.aianalyzer.dto.CallbackDto.RcaCallbackRequest;
import com.aianalyzer.dto.CallbackDto.ReportCallbackRequest;
import com.aianalyzer.dto.CallbackDto.TestCasesCallbackRequest;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.Executors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

@Component
public class DemoAgentBridge implements AgentBridge {

    private static final Logger log = LoggerFactory.getLogger(DemoAgentBridge.class);

    private final LocalRepoScanner repoScanner;
    private final AgentCallbackSink callbackSink;
    private final BackendExecutorRunner backendExecutorRunner;
    private final PlaywrightRunnerClient playwrightRunnerClient;

    public DemoAgentBridge(
            LocalRepoScanner repoScanner,
            AgentCallbackSink callbackSink,
            BackendExecutorRunner backendExecutorRunner,
            PlaywrightRunnerClient playwrightRunnerClient
    ) {
        this.repoScanner = repoScanner;
        this.callbackSink = callbackSink;
        this.backendExecutorRunner = backendExecutorRunner;
        this.playwrightRunnerClient = playwrightRunnerClient;
    }

    @Override
    public void startAnalysis(RunAnalysisCommand command) {
        Thread.ofVirtual().name("demo-agent-analysis-" + command.runId()).start(() -> executeAnalysisFlow(command));
    }

    @Override
    public void executeSelectedTests(RunExecutionCommand command) {
        Thread.ofVirtual().name("demo-agent-exec-" + command.runId()).start(() -> executeParallelSuite(command));
    }

    @Override
    public void requestRca(RunRcaCommand command) {
        Thread.ofVirtual().name("demo-agent-rca-" + command.runId()).start(() -> executeRcaAnalysis(command));
    }

    @Override
    public void applyApprovedFixAndReverify(RunFixCommand command) {
        Thread.ofVirtual().name("demo-agent-fix-" + command.reverifyRunId()).start(() -> executeFixAndReverify(command));
    }

    private void executeAnalysisFlow(RunAnalysisCommand command) {
        try {
            pauseSilently(900);
            callbackSink.recordProgress(command.runId(), new ProgressCallbackRequest(
                    "MANAGER_DISPATCHED",
                    "IN_PROGRESS",
                    "Local AI Manager Agent started analysis for " + command.jiraId(),
                    "ANALYZING"
            ));
            pauseSilently(900);

            RepoDiscovery discovery = repoScanner.scan(command.localRepoPath());
            String summaryMsg = String.format(
                    "Test Case Generator scanned %d backend, %d frontend, and %d security files in %s",
                    discovery.backendFiles().size(),
                    discovery.frontendFiles().size(),
                    discovery.securityFiles().size(),
                    command.localRepoPath()
            );
            callbackSink.recordProgress(command.runId(), new ProgressCallbackRequest(
                    "SCANNING_CODEBASE",
                    "DONE",
                    summaryMsg,
                    "ANALYZING"
            ));
            pauseSilently(900);

            callbackSink.recordGeneratedTestCases(
                    command.runId(),
                    new TestCasesCallbackRequest(buildTestCases(command, discovery))
            );
        } catch (Exception ex) {
            log.error("DemoAgentBridge analysis failed for run {}: {}", command.runId(), ex.getMessage(), ex);
            callbackSink.recordProgress(command.runId(), new ProgressCallbackRequest(
                    "AGENT_ERROR",
                    "ERROR",
                    "Analysis failed: " + ex.getMessage(),
                    "FAILED"
            ));
        }
    }

    private void executeParallelSuite(RunExecutionCommand command) {
        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            List<SelectedTestItem> backendTests = filterByCategory(command.selectedTests(), TestCategory.BACKEND);
            List<SelectedTestItem> browserTests = command.selectedTests().stream()
                    .filter(tc -> tc.category() == TestCategory.FRONTEND || tc.category() == TestCategory.SECURITY)
                    .toList();

            callbackSink.recordProgress(command.runId(), new ProgressCallbackRequest(
                    "PARALLEL_EXECUTION",
                    "IN_PROGRESS",
                    String.format("Dispatched %d Backend and %d Playwright (UI/Security) tests in parallel",
                            backendTests.size(), browserTests.size()),
                    "RUNNING"
            ));

            CompletableFuture<List<ExecutionResultItem>> backendFuture = CompletableFuture.supplyAsync(
                    () -> backendExecutorRunner.runBackendTests(command, backendTests), executor
            );
            CompletableFuture<List<ExecutionResultItem>> browserFuture = CompletableFuture.supplyAsync(
                    () -> playwrightRunnerClient.runBrowserTests(command, browserTests), executor
            );

            List<ExecutionResultItem> allResults = new ArrayList<>();
            allResults.addAll(backendFuture.join());
            allResults.addAll(browserFuture.join());

            long passed = allResults.stream().filter(r -> r.status() == TestCaseStatus.PASSED).count();
            long failed = allResults.stream().filter(r -> r.status() == TestCaseStatus.FAILED).count();
            String aiSummary = String.format(
                    "AI Manager Report for %s: %d of %d executed test(s) passed, %d failed. Evidence logs, screenshots, and videos saved.",
                    command.jiraId(), passed, allResults.size(), failed
            );

            callbackSink.recordReport(command.runId(), new ReportCallbackRequest(aiSummary, allResults));
        } catch (Exception ex) {
            log.error("Parallel execution failed for run {}: {}", command.runId(), ex.getMessage(), ex);
            callbackSink.recordProgress(command.runId(), new ProgressCallbackRequest(
                    "EXECUTION_ERROR",
                    "ERROR",
                    "Execution failed: " + ex.getMessage(),
                    "FAILED"
            ));
        }
    }

    private void executeRcaAnalysis(RunRcaCommand command) {
        try {
            pauseSilently(700);
            callbackSink.recordProgress(command.runId(), new ProgressCallbackRequest(
                    "ANALYZING_FAILURES",
                    "IN_PROGRESS",
                    "RCA Subagent inspecting logs, traces, and local code in " + command.localRepoPath(),
                    "ANALYZING"
            ));
            pauseSilently(700);

            RepoDiscovery discovery = repoScanner.scan(command.localRepoPath());
            List<RcaCallbackRequest> plans = command.failedTests().stream()
                    .map(item -> buildRcaItem(command, discovery, item))
                    .toList();

            callbackSink.recordRcaPlans(command.runId(), new RcaBatchCallbackRequest(plans));
        } catch (Exception ex) {
            log.error("DemoAgentBridge RCA failed for run {}: {}", command.runId(), ex.getMessage(), ex);
            callbackSink.recordProgress(command.runId(), new ProgressCallbackRequest(
                    "RCA_ERROR",
                    "ERROR",
                    "RCA generation failed: " + ex.getMessage(),
                    "REPORT_READY"
            ));
        }
    }

    private RcaCallbackRequest buildRcaItem(RunRcaCommand command, RepoDiscovery discovery, FailedTestItem item) {
        String targetFile = resolveTargetFile(item, discovery, command.jiraTitle().toLowerCase());
        String errDetail = item.errorMessage() != null && !item.errorMessage().isBlank()
                ? item.errorMessage()
                : "Contract or UI assertion mismatch during " + item.code();
        String rootCause = resolveRootCause(command, item, targetFile);
        String proposedDiff = resolveProposedDiff(command, item, targetFile);

        IssueCategory category = errDetail.toLowerCase().contains("connection") || errDetail.toLowerCase().contains("executable")
                ? IssueCategory.ENV_CONFIG
                : IssueCategory.APP_BUG;

        return new RcaCallbackRequest(
                rootCause,
                category,
                List.of(targetFile),
                proposedDiff,
                command.requestedByUserId(),
                item.code(),
                defaultDepartmentFor(item.category()),
                null
        );
    }

    private String resolveRootCause(RunRcaCommand command, FailedTestItem item, String targetFile) {
        String errDetail = item.errorMessage() != null && !item.errorMessage().isBlank()
                ? item.errorMessage()
                : "Contract or UI assertion mismatch during " + item.code();
        String guidanceNote = command.extraGuidance() != null && !command.extraGuidance().isBlank()
                ? " Engineer guidance considered: " + command.extraGuidance().trim() + "."
                : "";
        if (isLoginInlineBug(targetFile, errDetail)) {
            return "Root Cause in frontend/src/pages/LoginPage.tsx: <form> relies on native HTML5 `required` attributes instead of rendering a React inline validation alert (`role=\"alert\"`) when email or password are empty." + guidanceNote;
        }
        if (isAuthCacheBug(targetFile, errDetail)) {
            return "Root Cause in src/main/java/com/aianalyzer/controller/AuthController.java: POST /api/auth/login returns LoginResponse directly without Cache-Control: no-store header (CacheControl.noStore()), allowing intermediaries to cache JWT responses." + guidanceNote;
        }
        return String.format(
                "Root Cause identified for %s (%s): %s. Inspection of `%s` indicates a mismatch with %s acceptance criteria.%s",
                item.code(), item.category(), errDetail, targetFile, command.jiraId(), guidanceNote
        );
    }

    private String resolveProposedDiff(RunRcaCommand command, FailedTestItem item, String targetFile) {
        String errDetail = item.errorMessage() != null ? item.errorMessage() : "";
        if (isLoginInlineBug(targetFile, errDetail)) {
            return buildLoginInlineDiff();
        }
        if (isAuthCacheBug(targetFile, errDetail)) {
            return buildAuthControllerDiff();
        }
        return String.format(
                """
                --- a/%s
                +++ b/%s
                @@ -1,4 +1,5 @@
                -// Existing handler / validation for %s
                +// Patched handler & validation aligned with %s acceptance criteria
                +// Verified against %s (%s) — ready for local apply (no git commit)
                """,
                targetFile, targetFile, command.jiraId(), command.jiraId(), item.code(), item.category()
        );
    }

    private boolean isLoginInlineBug(String targetFile, String errDetail) {
        String lower = errDetail.toLowerCase();
        return targetFile.endsWith("LoginPage.tsx") && (lower.contains("inline") || lower.contains("required"));
    }

    private boolean isAuthCacheBug(String targetFile, String errDetail) {
        return targetFile.endsWith("AuthController.java") && errDetail.contains("Cache-Control");
    }

    private String resolveTargetFile(FailedTestItem item, RepoDiscovery discovery, String titleLower) {
        return switch (item.category()) {
            case BACKEND -> pickRelevantFile(discovery.backendFiles(), titleLower, "src/main/java/Controller.java");
            case FRONTEND -> pickRelevantFile(discovery.frontendFiles(), titleLower, "frontend/src/App.tsx");
            case SECURITY -> pickRelevantFile(discovery.securityFiles(), titleLower, "src/main/java/SecurityConfig.java");
        };
    }

    private Department defaultDepartmentFor(TestCategory category) {
        return switch (category) {
            case FRONTEND -> Department.UI;
            case BACKEND -> Department.DEV;
            case SECURITY -> Department.SECURITY;
        };
    }

    private String buildAuthControllerDiff() {
        return """
                --- a/src/main/java/com/aianalyzer/controller/AuthController.java
                +++ b/src/main/java/com/aianalyzer/controller/AuthController.java
                @@ -5,6 +5,8 @@
                 import com.aianalyzer.dto.AuthDto.UserProfile;
                 import com.aianalyzer.security.AuthenticatedUser;
                 import com.aianalyzer.service.AuthService;
                +import org.springframework.http.CacheControl;
                +import org.springframework.http.ResponseEntity;
                 import jakarta.validation.Valid;
                @@ -24,8 +26,10 @@
                     @PostMapping("/login")
                -    public LoginResponse login(@Valid @RequestBody LoginRequest request) {
                -        return authService.login(request);
                +    public ResponseEntity<LoginResponse> login(@Valid @RequestBody LoginRequest request) {
                +        return ResponseEntity.ok()
                +                .cacheControl(CacheControl.noStore())
                +                .body(authService.login(request));
                     }
                """;
    }

    private String buildLoginInlineDiff() {
        return """
                --- a/frontend/src/pages/LoginPage.tsx
                +++ b/frontend/src/pages/LoginPage.tsx
                @@ -26,6 +26,10 @@
                   const handleSubmit = async (e: FormEvent) => {
                     e.preventDefault();
                     setError(null);
                +    if (!email.trim() || !password.trim()) {
                +      setError('Email and password are required.');
                +      return;
                +    }
                     setSubmitting(true);
                @@ -103,10 +107,10 @@
                -            {error && (
                -              <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
                +            {error && (
                +              <div role="alert" data-testid="login-error" className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
                               {error}
                             </div>
                           )}
                -            <form onSubmit={handleSubmit} className="space-y-4">
                +            <form noValidate onSubmit={handleSubmit} className="space-y-4">
                """;
    }

    private void executeFixAndReverify(RunFixCommand command) {
        try {
            pauseSilently(600);
            boolean patched = applyLocalPatchIfApplicable(command);
            callbackSink.recordProgress(command.reverifyRunId(), new ProgressCallbackRequest(
                    "APPLYING_LOCAL_FIX",
                    "DONE",
                    (patched ? "Patched local file(s) in " : "Applied approved resolution plan to ")
                            + command.localRepoPath() + " (no git commit/push executed)",
                    "RUNNING"
            ));
            pauseSilently(patched ? 1800 : 600);

            RunExecutionCommand reverifyExec = new RunExecutionCommand(
                    command.reverifyRunId(),
                    command.jiraId(),
                    command.jiraTitle(),
                    command.localRepoPath(),
                    command.appBaseUrl(),
                    command.callbackBaseUrl(),
                    command.rawCallbackToken(),
                    command.testsToReverify()
            );
            executeParallelSuite(reverifyExec);
        } catch (Exception ex) {
            log.error("DemoAgentBridge fix/reverify failed for run {}: {}", command.reverifyRunId(), ex.getMessage(), ex);
            callbackSink.recordProgress(command.reverifyRunId(), new ProgressCallbackRequest(
                    "FIX_ERROR",
                    "ERROR",
                    "Fix & re-verify failed: " + ex.getMessage(),
                    "FAILED"
            ));
        }
    }

    private boolean applyLocalPatchIfApplicable(RunFixCommand command) {
        if (command.affectedFiles() == null) {
            return false;
        }
        if (command.affectedFiles().stream().anyMatch(f -> f.endsWith("LoginPage.tsx"))) {
            return applyLoginPagePatch(command.localRepoPath());
        }
        if (command.affectedFiles().stream().anyMatch(f -> f.endsWith("AuthController.java"))
                && command.rootCauseSummary() != null
                && command.rootCauseSummary().contains("Cache-Control")) {
            return applyAuthControllerPatch(command.localRepoPath());
        }
        return false;
    }

    private boolean applyLoginPagePatch(String localRepoPath) {
        Path loginFile = Path.of(localRepoPath, "frontend", "src", "pages", "LoginPage.tsx");
        if (!Files.isRegularFile(loginFile)) {
            return false;
        }
        try {
            String source = Files.readString(loginFile);
            if (source.contains("data-testid=\"login-error\"")) {
                return false;
            }
            String updated = source
                    .replace(
                            "    e.preventDefault();\r\n    setError(null);\r\n    setSubmitting(true);",
                            "    e.preventDefault();\r\n    setError(null);\r\n    if (!email.trim() || !password.trim()) {\r\n      setError('Email and password are required.');\r\n      return;\r\n    }\r\n    setSubmitting(true);"
                    )
                    .replace(
                            "    e.preventDefault();\n    setError(null);\n    setSubmitting(true);",
                            "    e.preventDefault();\n    setError(null);\n    if (!email.trim() || !password.trim()) {\n      setError('Email and password are required.');\n      return;\n    }\n    setSubmitting(true);"
                    )
                    .replace(
                            "<div className=\"mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700\">",
                            "<div role=\"alert\" data-testid=\"login-error\" className=\"mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700\">"
                    )
                    .replace(
                            "<form onSubmit={handleSubmit} className=\"space-y-4\">",
                            "<form noValidate onSubmit={handleSubmit} className=\"space-y-4\">"
                    );
            if (!updated.equals(source)) {
                Files.writeString(loginFile, updated);
                return true;
            }
        } catch (IOException ex) {
            log.error("Failed applying local patch to {}: {}", loginFile, ex.getMessage(), ex);
        }
        return false;
    }

    private boolean applyAuthControllerPatch(String localRepoPath) {
        Path authFile = Path.of(localRepoPath, "src", "main", "java", "com", "aianalyzer", "controller", "AuthController.java");
        if (!Files.isRegularFile(authFile)) {
            return false;
        }
        try {
            String source = Files.readString(authFile);
            if (source.contains("CacheControl.noStore()")) {
                return false;
            }
            String updated = source
                    .replace(
                            "import jakarta.validation.Valid;",
                            "import jakarta.validation.Valid;\nimport org.springframework.http.CacheControl;\nimport org.springframework.http.ResponseEntity;"
                    )
                    .replace(
                            "    public LoginResponse login(@Valid @RequestBody LoginRequest request) {\r\n        return authService.login(request);\r\n    }",
                            "    public ResponseEntity<LoginResponse> login(@Valid @RequestBody LoginRequest request) {\r\n        return ResponseEntity.ok()\r\n                .cacheControl(CacheControl.noStore())\r\n                .body(authService.login(request));\r\n    }"
                    )
                    .replace(
                            "    public LoginResponse login(@Valid @RequestBody LoginRequest request) {\n        return authService.login(request);\n    }",
                            "    public ResponseEntity<LoginResponse> login(@Valid @RequestBody LoginRequest request) {\n        return ResponseEntity.ok()\n                .cacheControl(CacheControl.noStore())\n                .body(authService.login(request));\n    }"
                    );
            if (!updated.equals(source)) {
                Files.writeString(authFile, updated);
                return true;
            }
        } catch (IOException ex) {
            log.error("Failed applying local patch to {}: {}", authFile, ex.getMessage(), ex);
        }
        return false;
    }

    private List<SelectedTestItem> filterByCategory(List<SelectedTestItem> items, TestCategory category) {
        return items.stream().filter(tc -> tc.category() == category).toList();
    }

    private List<GeneratedTestCaseItem> buildTestCases(RunAnalysisCommand command, RepoDiscovery discovery) {
        String contextText = (command.jiraTitle() + " " + command.jiraDescription()).toLowerCase();
        String backendRef = pickRelevantFile(discovery.backendFiles(), contextText, "API controller");
        String frontendRef = pickRelevantFile(discovery.frontendFiles(), contextText, "UI page");
        String securityRef = pickRelevantFile(discovery.securityFiles(), contextText, "SecurityConfig");
        List<String> criteria = extractCriteriaLines(command.jiraDescription());

        String c1 = criteria.size() > 0 ? criteria.get(0) : "Valid request succeeds for " + command.jiraTitle();
        String c2 = criteria.size() > 1 ? criteria.get(1) : "Invalid or malformed input returns structured HTTP 400/401 error";
        String c3 = criteria.size() > 2 ? criteria.get(2) : "Protected routes enforce authentication and RBAC permissions";
        String c4 = criteria.size() > 3 ? criteria.get(3) : "UI shows inline validation feedback and prevents duplicate submit";

        List<GeneratedTestCaseItem> cases = new ArrayList<>();
        cases.add(new GeneratedTestCaseItem(
                "TC-BE-01",
                TestCategory.BACKEND,
                toSelfExplanatoryTitle(c1, shortName(backendRef)),
                "Backend server running; valid test fixture available",
                List.of(
                        "Inspect request/response contract in " + backendRef,
                        "Execute valid request covering: " + c1,
                        "Verify HTTP 2xx status and JSON response fields"
                ),
                c1
        ));
        cases.add(new GeneratedTestCaseItem(
                "TC-BE-02",
                TestCategory.BACKEND,
                toSelfExplanatoryTitle(c2, shortName(backendRef)),
                "Backend server running",
                List.of(
                        "Send invalid or missing fields covering: " + c2,
                        "Verify HTTP 4xx status and structured error payload"
                ),
                c2
        ));
        cases.add(new GeneratedTestCaseItem(
                "TC-FE-01",
                TestCategory.FRONTEND,
                "Verify " + command.jiraTitle() + " primary user flow renders and completes cleanly (" + shortName(frontendRef) + ")",
                "App reachable at " + command.appBaseUrl(),
                List.of(
                        "Open " + command.appBaseUrl() + " in Chromium via Playwright",
                        "Verify UI component (" + frontendRef + ") renders without console/page errors",
                        "Capture passing screenshot and video proof"
                ),
                "Primary UI flow succeeds with zero uncaught browser errors"
        ));
        cases.add(new GeneratedTestCaseItem(
                "TC-FE-02",
                TestCategory.FRONTEND,
                toSelfExplanatoryTitle(c4, shortName(frontendRef)),
                "App reachable at " + command.appBaseUrl(),
                List.of(
                        "Open UI page (" + frontendRef + ") and test invalid/empty form submission",
                        "Verify inline validation message and disabled submit state"
                ),
                c4
        ));
        cases.add(new GeneratedTestCaseItem(
                "TC-SEC-01",
                TestCategory.SECURITY,
                toSelfExplanatoryTitle(c3, shortName(securityRef)),
                "Non-destructive security check against " + command.appBaseUrl(),
                List.of(
                        "Verify auth/RBAC enforcement defined in " + securityRef,
                        "Test access without token or with insufficient role",
                        "Assert HTTP 401/403 and no sensitive data in response"
                ),
                c3
        ));
        cases.add(new GeneratedTestCaseItem(
                "TC-SEC-02",
                TestCategory.SECURITY,
                "Response security headers are present and password hashes/tokens are never leaked in UI or API",
                "App reachable at " + command.appBaseUrl(),
                List.of(
                        "Inspect HTTP security headers (X-Content-Type-Options, X-Frame-Options)",
                        "Verify rendered DOM and API responses omit jiraTokenEncrypted and passwordHash"
                ),
                "Security headers enforced and credentials omitted from responses"
        ));
        return cases;
    }

    private String pickRelevantFile(List<String> files, String contextText, String fallback) {
        if (files.isEmpty()) {
            return fallback;
        }
        for (String file : files) {
            String base = shortName(file).replace(".java", "").replace(".tsx", "").toLowerCase();
            if (base.contains("auth") && (contextText.contains("login") || contextText.contains("jwt"))) {
                return file;
            }
            if (base.contains("login") && contextText.contains("login")) {
                return file;
            }
            if (base.contains("security") && (contextText.contains("rbac") || contextText.contains("token") || contextText.contains("auth"))) {
                return file;
            }
            if (base.contains("manager") && contextText.contains("rbac")) {
                return file;
            }
        }
        return files.get(0);
    }

    private List<String> extractCriteriaLines(String description) {
        List<String> lines = new ArrayList<>();
        if (description == null || description.isBlank()) {
            return lines;
        }
        for (String raw : description.split("\\r?\\n")) {
            String trimmed = raw.trim().replaceFirst("^(\\d+[.)]|[-*])\\s*", "");
            if (trimmed.length() >= 12 && !trimmed.toLowerCase().startsWith("acceptance criteria")) {
                lines.add(trimmed.endsWith(".") ? trimmed.substring(0, trimmed.length() - 1) : trimmed);
            }
        }
        return lines;
    }

    private String toSelfExplanatoryTitle(String criterion, String fileHint) {
        String clean = criterion.length() > 140 ? criterion.substring(0, 137) + "..." : criterion;
        return clean + " (" + fileHint + ")";
    }

    private String shortName(String path) {
        int idx = path.lastIndexOf('/');
        return idx >= 0 ? path.substring(idx + 1) : path;
    }

    private void pauseSilently(long millis) {
        try {
            Thread.sleep(millis);
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
        }
    }
}
