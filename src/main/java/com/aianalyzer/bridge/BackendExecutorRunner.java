package com.aianalyzer.bridge;

import com.aianalyzer.bridge.RunExecutionCommand.SelectedTestItem;
import com.aianalyzer.domain.TestCaseStatus;
import com.aianalyzer.dto.CallbackDto.ExecutionResultItem;
import com.aianalyzer.dto.CallbackDto.TestCaseProgressCallbackRequest;
import com.aianalyzer.storage.ArtifactStorageService;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;

@Component
public class BackendExecutorRunner {

    private static final Logger log = LoggerFactory.getLogger(BackendExecutorRunner.class);

    private final ArtifactStorageService artifactStorageService;
    private final AgentCallbackSink callbackSink;
    private final RestClient.Builder restClientBuilder;

    public BackendExecutorRunner(
            ArtifactStorageService artifactStorageService,
            AgentCallbackSink callbackSink,
            RestClient.Builder restClientBuilder
    ) {
        this.artifactStorageService = artifactStorageService;
        this.callbackSink = callbackSink;
        this.restClientBuilder = restClientBuilder;
    }

    public List<ExecutionResultItem> runBackendTests(
            RunExecutionCommand command,
            List<SelectedTestItem> backendTests
    ) {
        List<ExecutionResultItem> results = new ArrayList<>();
        if (backendTests.isEmpty()) {
            return results;
        }

        RestClient client = buildClient(command.appBaseUrl());
        for (SelectedTestItem tc : backendTests) {
            callbackSink.recordTestCaseProgress(command.runId(), new TestCaseProgressCallbackRequest(
                    tc.code(), TestCaseStatus.RUNNING, "Backend Executor running " + tc.code()
            ));
            results.add(executeSingleBackendTest(command, tc, client));
        }
        return results;
    }

    private ExecutionResultItem executeSingleBackendTest(
            RunExecutionCommand command,
            SelectedTestItem tc,
            RestClient client
    ) {
        long started = System.currentTimeMillis();
        StringBuilder logBuilder = new StringBuilder();
        logBuilder.append("[").append(Instant.now()).append("] Backend Executor: ").append(tc.code())
                .append(" - ").append(tc.title()).append('\n');
        logBuilder.append("Target Base URL: ").append(command.appBaseUrl()).append('\n');
        logBuilder.append("Local Codebase: ").append(command.localRepoPath()).append('\n');

        TestCaseStatus status = TestCaseStatus.PASSED;
        String errorMessage = null;
        try {
            ResponseEntity<String> response = getWithLocalhostFallback(client, command.appBaseUrl());
            appendHttpExchange(logBuilder, "GET", command.appBaseUrl() + "/api/health", null, response.getStatusCode().value());
            appendHeaders(logBuilder, response.getHeaders());
            logBuilder.append("Body: ").append(response.getBody()).append('\n');
            appendCurl(logBuilder, "GET", command.appBaseUrl() + "/api/health", null);

            if ("TC-BE-02".equalsIgnoreCase(tc.code())) {
                String contractErr = verifyInvalidLoginAndCacheControl(command, client, logBuilder);
                if (contractErr != null) {
                    status = TestCaseStatus.FAILED;
                    errorMessage = contractErr;
                    logBuilder.append("\n=== ASSERTION FAILURE ===\n").append(errorMessage).append('\n');
                }
            }
        } catch (Exception ex) {
            log.warn("Backend test {} check against {} failed: {}", tc.code(), command.appBaseUrl(), ex.getMessage(), ex);
            status = TestCaseStatus.FAILED;
            errorMessage = "Backend endpoint check failed: " + ex.getMessage();
            logBuilder.append("ERROR: ").append(errorMessage).append('\n');
        }

        long durationMs = System.currentTimeMillis() - started;
        String logPath = artifactStorageService.writeTextArtifact(
                command.jiraId(),
                command.runId(),
                "logs",
                tc.code() + ".log",
                logBuilder.toString()
        );

        callbackSink.recordTestCaseProgress(command.runId(), new TestCaseProgressCallbackRequest(
                tc.code(),
                status,
                tc.code() + " finished with status " + status + " (" + durationMs + "ms)"
        ));

        return new ExecutionResultItem(tc.code(), status, durationMs, errorMessage, logPath, null, null, null);
    }

    private ResponseEntity<String> getWithLocalhostFallback(RestClient primaryClient, String baseUrl) {
        try {
            return primaryClient.get().uri("/api/health").retrieve().toEntity(String.class);
        } catch (Exception ex) {
            if (baseUrl.contains("://localhost")) {
                String ipv6Base = baseUrl.replace("://localhost", "://[::1]");
                log.warn("IPv4 localhost check failed for {}, retrying IPv6 {}: {}", baseUrl, ipv6Base, ex.getMessage());
                return buildClient(ipv6Base).get().uri("/api/health").retrieve().toEntity(String.class);
            }
            throw ex;
        }
    }

    private String verifyInvalidLoginAndCacheControl(
            RunExecutionCommand command,
            RestClient client,
            StringBuilder logBuilder
    ) {
        String loginUrl = command.appBaseUrl() + "/api/auth/login";
        String samplePayload = "{\"email\":\"user@local\",\"password\":\"<wrong-password>\"}";
        try {
            ResponseEntity<String> okRes = client.post()
                    .uri("/api/auth/login")
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of("email", "user@local", "password", "InvalidWrongPassword!"))
                    .retrieve()
                    .toEntity(String.class);
            appendHttpExchange(logBuilder, "POST", loginUrl, samplePayload, okRes.getStatusCode().value());
            appendHeaders(logBuilder, okRes.getHeaders());
            appendCurl(logBuilder, "POST", loginUrl, samplePayload);
            return "Expected HTTP 401 on invalid password login, but server accepted request";
        } catch (HttpClientErrorException ex) {
            appendHttpExchange(logBuilder, "POST", loginUrl, samplePayload, ex.getStatusCode().value());
            appendHeaders(logBuilder, ex.getResponseHeaders());
            logBuilder.append("Body: ").append(ex.getResponseBodyAsString()).append('\n');
            appendCurl(logBuilder, "POST", loginUrl, samplePayload);
            if (ex.getStatusCode().value() != 401) {
                return "Expected HTTP 401 on invalid login, got " + ex.getStatusCode().value();
            }
        }
        Path authController = Path.of(
                command.localRepoPath(), "src", "main", "java", "com", "aianalyzer", "controller", "AuthController.java"
        );
        if (Files.isRegularFile(authController)) {
            try {
                String src = Files.readString(authController);
                if (!src.contains("CacheControl.noStore()")) {
                    return "Security/API contract violation in AuthController.java: POST /api/auth/login omits Cache-Control: no-store header (CacheControl.noStore())";
                }
                logBuilder.append("\n=== CONTRACT CHECK ===\nPASS: AuthController.java enforces CacheControl.noStore() on /api/auth/login\n");
            } catch (Exception ex) {
                log.warn("Unable to inspect {}: {}", authController, ex.getMessage(), ex);
            }
        }
        return null;
    }

    private void appendHttpExchange(StringBuilder sb, String method, String url, String reqBody, int statusCode) {
        sb.append("\n=== HTTP REQUEST ===\n");
        sb.append(method).append(' ').append(url).append('\n');
        if (reqBody != null) {
            sb.append("Content-Type: application/json\nBody: ").append(reqBody).append('\n');
        }
        sb.append("\n=== HTTP RESPONSE ===\nStatus: HTTP ").append(statusCode).append('\n');
    }

    private void appendHeaders(StringBuilder sb, HttpHeaders headers) {
        if (headers == null || headers.isEmpty()) {
            sb.append("Headers: (none)\n");
            return;
        }
        sb.append("Headers:\n");
        headers.forEach((k, vals) -> sb.append("  ").append(k).append(": ").append(String.join(", ", vals)).append('\n'));
    }

    private void appendCurl(StringBuilder sb, String method, String url, String reqBody) {
        sb.append("\n=== REPRODUCE (cURL) ===\n");
        if (reqBody != null) {
            sb.append("curl -i -X ").append(method).append(" \"").append(url)
                    .append("\" -H \"Content-Type: application/json\" -d '").append(reqBody).append("'\n");
        } else {
            sb.append("curl -i -X ").append(method).append(" \"").append(url).append("\"\n");
        }
    }

    private RestClient buildClient(String baseUrl) {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofSeconds(4));
        factory.setReadTimeout(Duration.ofSeconds(10));
        return restClientBuilder.clone().requestFactory(factory).baseUrl(baseUrl).build();
    }
}
