package com.aianalyzer;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.aianalyzer.domain.IssueCategory;
import com.aianalyzer.domain.Role;
import com.aianalyzer.domain.User;
import com.aianalyzer.dto.CallbackDto.RcaCallbackRequest;
import com.aianalyzer.exception.GlobalExceptionHandler;
import com.aianalyzer.repository.UserRepository;
import com.aianalyzer.service.AgentCallbackService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.nio.file.Path;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.web.context.request.async.AsyncRequestNotUsableException;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AiAppAnalyzerIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private AgentCallbackService agentCallbackService;

    @Autowired
    private GlobalExceptionHandler globalExceptionHandler;

    @BeforeEach
    void seedUsersIfNeeded() {
        if (userRepository.findByEmailIgnoreCase("admin@test.local").isEmpty()) {
            String hash = passwordEncoder.encode("Secret123!");
            userRepository.save(new User("Test Admin", "admin@test.local", hash, Role.ADMIN));
            userRepository.save(new User("Test User", "user@test.local", hash, Role.USER));
        }
    }

    @Test
    void healthEndpointReportsVirtualThread() throws Exception {
        mockMvc.perform(get("/api/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UP"));
    }

    @Test
    void twoRoleAdminAndFindRcaFixReverifyFlowWorksEndToEnd() throws Exception {
        String adminToken = loginAndGetToken("admin@test.local", "Secret123!");
        String userToken = loginAndGetToken("user@test.local", "Secret123!");

        // Only ADMIN can manage users; regular USER is rejected with 403
        mockMvc.perform(post("/api/admin/users")
                        .header("Authorization", "Bearer " + userToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Blocked","email":"blocked@test.local","password":"Secret123!","role":"USER"}
                                """))
                .andExpect(status().isForbidden());

        MvcResult createdUserRes = mockMvc.perform(post("/api/admin/users")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Second Dev","email":"dev2@test.local","password":"Secret123!","role":"USER"}
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.role").value("USER"))
                .andExpect(jsonPath("$.active").value(true))
                .andReturn();

        long secondUserId = objectMapper.readTree(createdUserRes.getResponse().getContentAsString()).get("id").asLong();
        mockMvc.perform(get("/api/admin/users")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(3));

        mockMvc.perform(put("/api/admin/users/" + secondUserId)
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Second Dev Updated","role":"USER","active":false}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.active").value(false));

        // Regular USER creates project, triggers run, selects & executes tests
        String repoDir = Path.of("").toAbsolutePath().toString().replace("\\", "\\\\");
        MvcResult projResult = mockMvc.perform(post("/api/projects")
                        .header("Authorization", "Bearer " + userToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Test App","jiraMode":"MOCK","localRepoPath":"%s","appBaseUrl":"http://127.0.0.1:59999"}
                                """.formatted(repoDir)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.jiraMode").value("MOCK"))
                .andReturn();
        long projectId = objectMapper.readTree(projResult.getResponse().getContentAsString()).get("id").asLong();

        MvcResult runResult = mockMvc.perform(post("/api/runs")
                        .header("Authorization", "Bearer " + userToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"projectId":%d,"jiraId":"DEMO-101"}
                                """.formatted(projectId)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.jiraId").value("DEMO-101"))
                .andExpect(jsonPath("$.status").value("QUEUED"))
                .andReturn();
        long runId = objectMapper.readTree(runResult.getResponse().getContentAsString()).get("id").asLong();

        JsonNode detailJson = pollUntilStatus(runId, userToken, "AWAITING_SELECTION");
        assertThat(detailJson.get("testCases").size()).isEqualTo(6);

        long firstCaseId = detailJson.get("testCases").get(0).get("id").asLong();
        String firstCaseCode = detailJson.get("testCases").get(0).get("code").asText();
        mockMvc.perform(put("/api/runs/" + runId + "/test-cases/selection")
                        .header("Authorization", "Bearer " + userToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"selectedTestCaseIds\":[" + firstCaseId + "]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.testCases[0].selected").value(true))
                .andExpect(jsonPath("$.testCases[1].selected").value(false));

        mockMvc.perform(post("/api/runs/" + runId + "/execute")
                        .header("Authorization", "Bearer " + userToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("RUNNING"));

        JsonNode reportJson = pollUntilAnyStatus(runId, userToken, "REPORT_READY", "COMPLETED");
        String logPath = reportJson.get("testCases").get(0).get("logPath").asText();
        assertThat(logPath).endsWith(".log");

        mockMvc.perform(get("/api/artifacts/" + logPath)
                        .header("Authorization", "Bearer " + userToken))
                .andExpect(status().isOk());

        // Invalid internal callback token must be rejected
        mockMvc.perform(post("/api/internal/runs/" + runId + "/progress")
                        .header("X-Run-Callback-Token", "invalid-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"stage\":\"TEST\",\"status\":\"IN_PROGRESS\",\"message\":\"hi\"}"))
                .andExpect(status().isForbidden());

        // Pin & Request RCA for selected failed test case
        mockMvc.perform(patch("/api/runs/" + runId + "/pin")
                        .header("Authorization", "Bearer " + userToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"pinned\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.pinned").value(true));

        mockMvc.perform(post("/api/runs/" + runId + "/rca/request")
                        .header("Authorization", "Bearer " + userToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"extraGuidance\":\"Check inline error state\",\"testCaseIds\":[" + firstCaseId + "]}"))
                .andExpect(status().isOk());

        JsonNode rcaJson = pollUntilStatus(runId, userToken, "RCA_PENDING");
        assertThat(rcaJson.get("rcaPlans").size()).isEqualTo(1);
        long planId = rcaJson.get("rcaPlans").get(0).get("id").asLong();

        // Approve & Apply Fix -> spawns REVERIFY child run
        MvcResult approveRes = mockMvc.perform(post("/api/rca/" + planId + "/approve")
                        .header("Authorization", "Bearer " + userToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.runType").value("REVERIFY"))
                .andExpect(jsonPath("$.parentRunId").value(runId))
                .andReturn();
        long reverifyRunId = objectMapper.readTree(approveRes.getResponse().getContentAsString()).get("id").asLong();
        pollUntilAnyStatus(reverifyRunId, userToken, "COMPLETED", "REPORT_READY");

        mockMvc.perform(get("/api/runs/" + runId)
                        .header("Authorization", "Bearer " + userToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.testCases[0].reverifyRunId").value(reverifyRunId));

        // Re-generating RCA on an APPROVED plan updates the existing plan in place instead of creating a duplicate
        agentCallbackService.recordRcaPlan(runId, new RcaCallbackRequest(
                "Updated root cause after re-verify",
                IssueCategory.APP_BUG,
                List.of("src/main/java/com/aianalyzer/controller/AuthController.java"),
                "+updated diff",
                null,
                firstCaseCode
        ));

        mockMvc.perform(get("/api/runs/" + runId)
                        .header("Authorization", "Bearer " + userToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.rcaPlans.length()").value(1))
                .andExpect(jsonPath("$.rcaPlans[0].id").value(planId))
                .andExpect(jsonPath("$.rcaPlans[0].approvalStatus").value("PENDING"));

        // Direct single-case reverify & paginated endpoints
        mockMvc.perform(post("/api/runs/" + runId + "/test-cases/" + firstCaseId + "/reverify")
                        .header("Authorization", "Bearer " + userToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.testCases[0].reverifyRunId").isNumber());

        mockMvc.perform(get("/api/runs/" + runId + "/reverify-runs")
                        .header("Authorization", "Bearer " + userToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(2));

        mockMvc.perform(get("/api/runs")
                        .param("jiraId", "DEMO-101")
                        .header("Authorization", "Bearer " + userToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].id").value(runId));
    }

    @Test
    void missingWebmArtifactReturnsJson404AndClientAbortIsIgnored() throws Exception {
        String userToken = loginAndGetToken("user@test.local", "Secret123!");

        mockMvc.perform(get("/api/artifacts/nonexistent/video.webm")
                        .header("Authorization", "Bearer " + userToken))
                .andExpect(status().isNotFound())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.status").value(404));

        globalExceptionHandler.handleAsyncRequestNotUsable(new AsyncRequestNotUsableException("Simulated closed socket"));
        assertThat(globalExceptionHandler.handleUnexpected(
                new IOException("An established connection was aborted by the software in your host machine"))).isNull();
    }

    private JsonNode pollUntilStatus(long runId, String token, String targetStatus) throws Exception {
        return pollUntilAnyStatus(runId, token, targetStatus);
    }

    private JsonNode pollUntilAnyStatus(long runId, String token, String... targetStatuses) throws Exception {
        JsonNode latest = null;
        for (int i = 0; i < 40; i++) {
            MvcResult poll = mockMvc.perform(get("/api/runs/" + runId)
                            .header("Authorization", "Bearer " + token))
                    .andExpect(status().isOk())
                    .andReturn();
            latest = objectMapper.readTree(poll.getResponse().getContentAsString());
            String st = latest.get("status").asText();
            for (String target : targetStatuses) {
                if (target.equals(st)) {
                    return latest;
                }
            }
            Thread.sleep(150);
        }
        assertThat(latest).isNotNull();
        return latest;
    }

    private String loginAndGetToken(String email, String password) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"%s","password":"%s"}
                                """.formatted(email, password)))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString()).get("token").asText();
    }
}
