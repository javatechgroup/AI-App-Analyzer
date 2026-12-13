package com.aianalyzer.bridge;

import com.aianalyzer.bridge.RunExecutionCommand.SelectedTestItem;
import com.aianalyzer.domain.TestCaseStatus;
import com.aianalyzer.dto.CallbackDto.ExecutionResultItem;
import com.aianalyzer.dto.CallbackDto.TestCaseProgressCallbackRequest;
import com.aianalyzer.storage.ArtifactStorageService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.TimeUnit;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

@Component
public class PlaywrightRunnerClient {

    private static final Logger log = LoggerFactory.getLogger(PlaywrightRunnerClient.class);

    private final ArtifactStorageService artifactStorageService;
    private final AgentCallbackSink callbackSink;
    private final ObjectMapper objectMapper;

    public PlaywrightRunnerClient(
            ArtifactStorageService artifactStorageService,
            AgentCallbackSink callbackSink,
            ObjectMapper objectMapper
    ) {
        this.artifactStorageService = artifactStorageService;
        this.callbackSink = callbackSink;
        this.objectMapper = objectMapper;
    }

    public List<ExecutionResultItem> runBrowserTests(
            RunExecutionCommand command,
            List<SelectedTestItem> tests
    ) {
        if (tests.isEmpty()) {
            return List.of();
        }
        for (SelectedTestItem tc : tests) {
            callbackSink.recordTestCaseProgress(command.runId(), new TestCaseProgressCallbackRequest(
                    tc.code(), TestCaseStatus.RUNNING, "Playwright Chromium executing " + tc.code()
            ));
        }

        Path runnerDir = Path.of("playwright-runner").toAbsolutePath().normalize();
        if (!Files.exists(runnerDir.resolve("node_modules/playwright"))) {
            log.warn("Playwright node_modules not installed in {}; recording fallback evidence logs", runnerDir);
            return buildFallbackResults(command, tests, "Playwright runner not installed in " + runnerDir);
        }

        try {
            return invokePlaywrightProcess(command, tests, runnerDir);
        } catch (Exception ex) {
            log.error("Playwright execution failed for run {}: {}", command.runId(), ex.getMessage(), ex);
            return buildFallbackResults(command, tests, "Playwright process error: " + ex.getMessage());
        }
    }

    private List<ExecutionResultItem> invokePlaywrightProcess(
            RunExecutionCommand command,
            List<SelectedTestItem> tests,
            Path runnerDir
    ) throws IOException, InterruptedException {
        Path runDir = artifactStorageService.ensureRunDir(command.jiraId(), command.runId(), "");
        Path inputFile = runDir.resolve("pw-input.json");
        Path outputFile = runDir.resolve("pw-output.json");

        Map<String, Object> payload = Map.of(
                "runId", command.runId(),
                "jiraId", command.jiraId(),
                "appBaseUrl", command.appBaseUrl(),
                "runDir", runDir.toString(),
                "tests", tests
        );
        objectMapper.writeValue(inputFile.toFile(), payload);

        ProcessBuilder pb = new ProcessBuilder(
                "node", "run-suite.mjs", inputFile.toString(), outputFile.toString()
        );
        pb.directory(runnerDir.toFile());
        pb.redirectErrorStream(true);
        Process process = pb.start();
        String procOutput = new String(process.getInputStream().readAllBytes());
        boolean finished = process.waitFor(90, TimeUnit.SECONDS);
        if (!finished || process.exitValue() != 0 || !Files.exists(outputFile)) {
            if (!finished) {
                process.destroyForcibly();
            }
            return buildFallbackResults(command, tests, "Playwright runner exited abnormally: " + procOutput);
        }

        return parseOutput(command, outputFile);
    }

    private List<ExecutionResultItem> parseOutput(RunExecutionCommand command, Path outputFile) throws IOException {
        JsonNode root = objectMapper.readTree(outputFile.toFile());
        List<ExecutionResultItem> items = new ArrayList<>();
        for (JsonNode node : root.path("results")) {
            String code = node.path("code").asText();
            TestCaseStatus status = TestCaseStatus.valueOf(node.path("status").asText("FAILED"));
            long durationMs = node.path("durationMs").asLong(0);
            String errorMsg = node.path("errorMessage").isNull() ? null : node.path("errorMessage").asText(null);
            String logPath = textOrNull(node.path("logPath"));
            String screenshotPath = textOrNull(node.path("screenshotPath"));
            String videoPath = textOrNull(node.path("videoPath"));
            String tracePath = textOrNull(node.path("tracePath"));

            callbackSink.recordTestCaseProgress(command.runId(), new TestCaseProgressCallbackRequest(
                    code, status, code + " completed (" + status + ", " + durationMs + "ms)"
            ));
            items.add(new ExecutionResultItem(code, status, durationMs, errorMsg, logPath, screenshotPath, videoPath, tracePath));
        }
        return items;
    }

    private List<ExecutionResultItem> buildFallbackResults(
            RunExecutionCommand command,
            List<SelectedTestItem> tests,
            String reason
    ) {
        List<ExecutionResultItem> results = new ArrayList<>();
        for (SelectedTestItem tc : tests) {
            String logPath = artifactStorageService.writeTextArtifact(
                    command.jiraId(), command.runId(), "logs", tc.code() + ".log", reason + "\n"
            );
            callbackSink.recordTestCaseProgress(command.runId(), new TestCaseProgressCallbackRequest(
                    tc.code(), TestCaseStatus.FAILED, tc.code() + " failed: " + reason
            ));
            results.add(new ExecutionResultItem(tc.code(), TestCaseStatus.FAILED, 0L, reason, logPath, null, null, null));
        }
        return results;
    }

    private String textOrNull(JsonNode node) {
        return node == null || node.isNull() || node.isMissingNode() ? null : node.asText();
    }
}
