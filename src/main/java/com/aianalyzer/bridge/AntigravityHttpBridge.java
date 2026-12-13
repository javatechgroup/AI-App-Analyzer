package com.aianalyzer.bridge;

import com.aianalyzer.config.AppProperties;
import com.aianalyzer.exception.BadRequestException;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

@Component
public class AntigravityHttpBridge implements AgentBridge {

    private static final Logger log = LoggerFactory.getLogger(AntigravityHttpBridge.class);

    private final AppProperties appProperties;
    private final RestClient.Builder restClientBuilder;

    public AntigravityHttpBridge(AppProperties appProperties, RestClient.Builder restClientBuilder) {
        this.appProperties = appProperties;
        this.restClientBuilder = restClientBuilder;
    }

    @Override
    public void startAnalysis(RunAnalysisCommand command) {
        var cfg = appProperties.agentBridge();
        if (isBlank(cfg.antigravityLsAddress()) || isBlank(cfg.antigravityCsrfToken())) {
            throw new BadRequestException("ANTIGRAVITY_LS_ADDRESS and ANTIGRAVITY_CSRF_TOKEN are required for antigravity-http mode");
        }
        dispatchConversation(
                "AI-App-Analyzer Run #" + command.runId() + " (" + command.jiraId() + ")",
                command.jiraId(),
                buildManagerPrompt(command),
                command.runId()
        );
    }

    @Override
    public void executeSelectedTests(RunExecutionCommand command) {
        var cfg = appProperties.agentBridge();
        if (isBlank(cfg.antigravityLsAddress()) || isBlank(cfg.antigravityCsrfToken())) {
            throw new BadRequestException("ANTIGRAVITY_LS_ADDRESS and ANTIGRAVITY_CSRF_TOKEN are required for antigravity-http mode");
        }
        dispatchConversation(
                "AI-App-Analyzer Execute Run #" + command.runId() + " (" + command.jiraId() + ")",
                command.jiraId(),
                buildExecutionPrompt(command),
                command.runId()
        );
    }

    @Override
    public void requestRca(RunRcaCommand command) {
        var cfg = appProperties.agentBridge();
        if (isBlank(cfg.antigravityLsAddress()) || isBlank(cfg.antigravityCsrfToken())) {
            throw new BadRequestException("ANTIGRAVITY_LS_ADDRESS and ANTIGRAVITY_CSRF_TOKEN are required for antigravity-http mode");
        }
        dispatchConversation(
                "AI-App-Analyzer RCA Run #" + command.runId() + " (" + command.jiraId() + ")",
                command.jiraId(),
                buildRcaPrompt(command),
                command.runId()
        );
    }

    @Override
    public void applyApprovedFixAndReverify(RunFixCommand command) {
        var cfg = appProperties.agentBridge();
        if (isBlank(cfg.antigravityLsAddress()) || isBlank(cfg.antigravityCsrfToken())) {
            throw new BadRequestException("ANTIGRAVITY_LS_ADDRESS and ANTIGRAVITY_CSRF_TOKEN are required for antigravity-http mode");
        }
        dispatchConversation(
                "AI-App-Analyzer Reverify Run #" + command.reverifyRunId() + " (" + command.jiraId() + ")",
                command.jiraId(),
                buildFixPrompt(command),
                command.reverifyRunId()
        );
    }

    private void dispatchConversation(String title, String jiraId, String prompt, Long runId) {
        var cfg = appProperties.agentBridge();
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofSeconds(5));
        factory.setReadTimeout(Duration.ofSeconds(20));

        RestClient client = restClientBuilder.clone()
                .requestFactory(factory)
                .baseUrl("http://" + cfg.antigravityLsAddress().trim())
                .defaultHeader("Content-Type", MediaType.APPLICATION_JSON_VALUE)
                .defaultHeader("Connect-Protocol-Version", "1")
                .defaultHeader("x-antigravity-csrf-token", cfg.antigravityCsrfToken().trim())
                .build();

        Map<String, Object> body = Map.of(
                "title", title,
                "model", "pro",
                "tags", List.of("ai-app-analyzer", jiraId),
                "prompt", List.of(Map.of("text", prompt))
        );

        Thread.ofVirtual().name("agy-http-run-" + runId).start(() -> {
            try {
                client.post()
                        .uri("/product.v1.ConversationService/CreateConversation")
                        .body(body)
                        .retrieve()
                        .toBodilessEntity();
            } catch (Exception ex) {
                log.error("Failed dispatching run {} to Antigravity ConversationService: {}",
                        runId, ex.getMessage(), ex);
            }
        });
    }

    private String buildExecutionPrompt(RunExecutionCommand command) {
        StringBuilder tests = new StringBuilder();
        for (var tc : command.selectedTests()) {
            tests.append("- ").append(tc.code()).append(" [").append(tc.category()).append("] ")
                    .append(tc.title()).append(" (Expected: ").append(tc.expectedResult()).append(")\n");
        }
        return """
                You are the AI Manager Agent executing Phase 3 for Run ID %d (%s - %s).
                Local Source Folder: %s
                Target App URL: %s

                Selected Test Cases:
                %s

                Delegate BACKEND tests to `backend-executor`, FRONTEND tests to `frontend-playwright-executor`, and SECURITY tests to `security-executor`.
                Stream test-case progress to %s/api/internal/runs/%d/test-case-progress and submit final report to %s/api/internal/runs/%d/report with header `X-Run-Callback-Token: %s`.
                """.formatted(
                command.runId(), command.jiraId(), command.jiraTitle(),
                command.localRepoPath(), command.appBaseUrl(), tests,
                command.callbackBaseUrl(), command.runId(),
                command.callbackBaseUrl(), command.runId(), command.rawCallbackToken()
        );
    }

    private String buildRcaPrompt(RunRcaCommand command) {
        StringBuilder failedList = new StringBuilder();
        for (var tc : command.failedTests()) {
            failedList.append("- ").append(tc.code()).append(" [").append(tc.category()).append("] ")
                    .append(tc.title()).append("\n");
        }
        return """
                You are the AI Manager Agent running Phase 4 RCA for Run ID %d (%s - %s).
                Local Source Folder: %s
                Extra Guidance: %s

                Failing Test Cases:
                %s

                Invoke `rca-resolver` subagent to inspect failed logs/traces and source files, then POST one Root Cause & Proposed Diff per failing test case to:
                %s/api/internal/runs/%d/rca-plans (header `X-Run-Callback-Token: %s`).
                Do NOT modify any files until Engineer approval. Never execute git commit or git push.
                """.formatted(
                command.runId(), command.jiraId(), command.jiraTitle(),
                command.localRepoPath(), command.extraGuidance() == null ? "None" : command.extraGuidance(),
                failedList,
                command.callbackBaseUrl(), command.runId(), command.rawCallbackToken()
        );
    }

    private String buildFixPrompt(RunFixCommand command) {
        return """
                You are the AI Manager Agent applying an Engineer-APPROVED fix for Run ID %d (Original #%d, %s).
                Local Source Folder: %s
                Target App URL: %s

                Approved Diff:
                %s

                Apply the patch ONLY to the local files, NEVER run git commit or git push, re-run the failed tests, and submit the verification report to:
                %s/api/internal/runs/%d/report (header `X-Run-Callback-Token: %s`).
                """.formatted(
                command.reverifyRunId(), command.originalRunId(), command.jiraId(),
                command.localRepoPath(), command.appBaseUrl(), command.proposedDiff(),
                command.callbackBaseUrl(), command.reverifyRunId(), command.rawCallbackToken()
        );
    }

    private String buildManagerPrompt(RunAnalysisCommand command) {
        return """
                You are the AI Manager Agent for AI-App-Analyzer (Run ID: %d).
                Use the `.agents/skills/manager-orchestrator/SKILL.md` and `.agents/skills/testcase-generator/SKILL.md` workflows.

                Jira Issue: %s — %s
                Acceptance Criteria:
                %s

                Local Source Code Folder: %s
                Target Application URL: %s

                Report live progress and generated test cases back to:
                - Progress POST: %s/api/internal/runs/%d/progress
                - Test Cases POST: %s/api/internal/runs/%d/test-cases
                Include header: `X-Run-Callback-Token: %s`

                Rules:
                1. Invoke the Test Case Generator subagent to analyze the local source code folder and Jira criteria.
                2. Generate BACKEND, FRONTEND, and SECURITY test cases.
                3. Never run git commit or git push.
                """.formatted(
                command.runId(),
                command.jiraId(),
                command.jiraTitle(),
                command.jiraDescription(),
                command.localRepoPath(),
                command.appBaseUrl(),
                command.callbackBaseUrl(),
                command.runId(),
                command.callbackBaseUrl(),
                command.runId(),
                command.rawCallbackToken()
        );
    }

    private boolean isBlank(String value) {
        return value == null || value.isBlank();
    }
}
