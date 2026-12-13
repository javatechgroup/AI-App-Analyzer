package com.aianalyzer;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.aianalyzer.domain.Department;
import com.aianalyzer.domain.Role;
import com.aianalyzer.domain.TestCaseStatus;
import com.aianalyzer.domain.User;
import com.aianalyzer.dto.CallbackDto.ExecutionResultItem;
import com.aianalyzer.dto.CallbackDto.ReportCallbackRequest;
import com.aianalyzer.repository.UserRepository;
import com.aianalyzer.service.AgentCallbackService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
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

    @BeforeEach
    void seedUsersIfNeeded() {
        if (userRepository.findByEmailIgnoreCase("admin@test.local").isEmpty()) {
            String hash = passwordEncoder.encode("Secret123!");
            userRepository.save(new User("Test Admin", "admin@test.local", hash, Role.ADMIN, Department.ALL, null));
            User qaMgr = userRepository.save(new User("QA Mgr", "qamgr@test.local", hash, Role.MANAGER, Department.QA, null));
            User uiMgr = userRepository.save(new User("UI Mgr", "uimgr@test.local", hash, Role.MANAGER, Department.UI, null));
            userRepository.save(new User("QA Tester", "qa@test.local", hash, Role.QA_TESTER, Department.QA, qaMgr.getId()));
            userRepository.save(new User("UI Dev", "uidev@test.local", hash, Role.UI_DEVELOPER, Department.UI, uiMgr.getId()));
        }
    }

    @Test
    void healthEndpointReportsVirtualThread() throws Exception {
        mockMvc.perform(get("/api/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UP"));
    }

    @Test
    void adminAndManagerHierarchyAndMockRunFlowWorkEndToEnd() throws Exception {
        String adminToken = loginAndGetToken("admin@test.local", "Secret123!");

        mockMvc.perform(post("/api/admin/managers")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Dev Mgr","email":"devmgr@test.local","password":"Secret123!","department":"DEV"}
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.role").value("MANAGER"))
                .andExpect(jsonPath("$.department").value("DEV"));

        String qaMgrToken = loginAndGetToken("qamgr@test.local", "Secret123!");
        mockMvc.perform(post("/api/admin/managers")
                        .header("Authorization", "Bearer " + qaMgrToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Blocked","email":"blocked@test.local","password":"Secret123!","department":"UI"}
                                """))
                .andExpect(status().isForbidden());

        MvcResult teamResult = mockMvc.perform(post("/api/manager/team")
                        .header("Authorization", "Bearer " + qaMgrToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"New QA","email":"newqa@test.local","password":"Secret123!"}
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.role").value("QA_TESTER"))
                .andExpect(jsonPath("$.department").value("QA"))
                .andReturn();

        JsonNode teamJson = objectMapper.readTree(teamResult.getResponse().getContentAsString());
        assertThat(teamJson.get("id").asLong()).isPositive();

        String repoDir = Path.of("").toAbsolutePath().toString().replace("\\", "\\\\");
        String qaToken = loginAndGetToken("qa@test.local", "Secret123!");
        MvcResult projResult = mockMvc.perform(post("/api/projects")
                        .header("Authorization", "Bearer " + qaToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Test App","jiraMode":"MOCK","localRepoPath":"%s","appBaseUrl":"http://localhost:5173"}
                                """.formatted(repoDir)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.jiraMode").value("MOCK"))
                .andReturn();

        long projectId = objectMapper.readTree(projResult.getResponse().getContentAsString()).get("id").asLong();

        MvcResult runResult = mockMvc.perform(post("/api/runs")
                        .header("Authorization", "Bearer " + qaToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"projectId":%d,"jiraId":"DEMO-101"}
                                """.formatted(projectId)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.jiraId").value("DEMO-101"))
                .andExpect(jsonPath("$.status").value("QUEUED"))
                .andExpect(jsonPath("$.events.length()").value(2))
                .andReturn();

        long runId = objectMapper.readTree(runResult.getResponse().getContentAsString()).get("id").asLong();

        // Wait briefly for Virtual Thread DemoAgentBridge to generate test cases
        JsonNode detailJson = null;
        for (int i = 0; i < 40; i++) {
            MvcResult poll = mockMvc.perform(get("/api/runs/" + runId)
                            .header("Authorization", "Bearer " + qaToken))
                    .andExpect(status().isOk())
                    .andReturn();
            detailJson = objectMapper.readTree(poll.getResponse().getContentAsString());
            if ("AWAITING_SELECTION".equals(detailJson.get("status").asText())) {
                break;
            }
            Thread.sleep(150);
        }
        assertThat(detailJson).isNotNull();
        assertThat(detailJson.get("status").asText()).isEqualTo("AWAITING_SELECTION");
        assertThat(detailJson.get("testCases").size()).isEqualTo(6);

        long firstCaseId = detailJson.get("testCases").get(0).get("id").asLong();
        mockMvc.perform(put("/api/runs/" + runId + "/test-cases/selection")
                        .header("Authorization", "Bearer " + qaToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"selectedTestCaseIds\":[" + firstCaseId + "]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.testCases[0].selected").value(true))
                .andExpect(jsonPath("$.testCases[1].selected").value(false));

        mockMvc.perform(post("/api/runs/" + runId + "/execute")
                        .header("Authorization", "Bearer " + qaToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("RUNNING"));

        // Wait for Phase 3 parallel runner to produce report and artifact log
        JsonNode reportJson = null;
        for (int i = 0; i < 40; i++) {
            MvcResult poll = mockMvc.perform(get("/api/runs/" + runId)
                            .header("Authorization", "Bearer " + qaToken))
                    .andExpect(status().isOk())
                    .andReturn();
            reportJson = objectMapper.readTree(poll.getResponse().getContentAsString());
            String st = reportJson.get("status").asText();
            if ("REPORT_READY".equals(st) || "COMPLETED".equals(st)) {
                break;
            }
            Thread.sleep(150);
        }
        assertThat(reportJson).isNotNull();
        assertThat(reportJson.get("status").asText()).isIn("REPORT_READY", "COMPLETED");
        assertThat(reportJson.get("aiSummary").asText()).contains("AI Manager Report");
        String logPath = reportJson.get("testCases").get(0).get("logPath").asText();
        assertThat(logPath).endsWith(".log");

        mockMvc.perform(get("/api/artifacts/" + logPath)
                        .header("Authorization", "Bearer " + qaToken))
                .andExpect(status().isOk());

        // Invalid internal callback token must be rejected
        mockMvc.perform(post("/api/internal/runs/" + runId + "/progress")
                        .header("X-Run-Callback-Token", "invalid-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"stage\":\"TEST\",\"status\":\"IN_PROGRESS\",\"message\":\"hi\"}"))
                .andExpect(status().isForbidden());

        // Phase 4: Pin, Assign, Request RCA, QA approve blocked (403), UI Dev approves -> REVERIFY run
        mockMvc.perform(patch("/api/runs/" + runId + "/pin")
                        .header("Authorization", "Bearer " + qaToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"pinned\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.pinned").value(true));

        Long uiDevId = userRepository.findByEmailIgnoreCase("uidev@test.local").orElseThrow().getId();
        mockMvc.perform(patch("/api/runs/" + runId + "/assign")
                        .header("Authorization", "Bearer " + qaToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"assignedToUserId\":" + uiDevId + "}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.assignedToUserId").value(uiDevId));

        // Assign failed test case directly on Tests & Evidence, then trigger selective RCA for just that case
        mockMvc.perform(patch("/api/runs/" + runId + "/test-cases/" + firstCaseId + "/assign")
                        .header("Authorization", "Bearer " + qaToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"assignedToUserId\":" + uiDevId + "}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.testCases[0].assignedToUserId").value(uiDevId));

        mockMvc.perform(post("/api/runs/" + runId + "/rca/request")
                        .header("Authorization", "Bearer " + qaToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"extraGuidance\":\"Check endpoint port and contract\",\"testCaseIds\":[" + firstCaseId + "]}"))
                .andExpect(status().isOk());

        JsonNode rcaJson = null;
        for (int i = 0; i < 40; i++) {
            MvcResult poll = mockMvc.perform(get("/api/runs/" + runId)
                            .header("Authorization", "Bearer " + qaToken))
                    .andExpect(status().isOk())
                    .andReturn();
            rcaJson = objectMapper.readTree(poll.getResponse().getContentAsString());
            if ("RCA_PENDING".equals(rcaJson.get("status").asText()) && rcaJson.get("rcaPlans").size() > 0) {
                break;
            }
            Thread.sleep(150);
        }
        assertThat(rcaJson).isNotNull();
        long planId = rcaJson.get("rcaPlans").get(0).get("id").asLong();
        assertThat(rcaJson.get("rcaPlans").get(0).get("testCaseCode").asText()).isEqualTo("TC-BE-01");
        assertThat(rcaJson.get("rcaPlans").get(0).get("assignedToUserId").asLong()).isEqualTo(uiDevId);

        // Clear run-level assignee, then assign individual RCA bug plan directly to UI Dev (verifying per-bug assignedToMe)
        mockMvc.perform(patch("/api/runs/" + runId + "/assign")
                        .header("Authorization", "Bearer " + qaToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"assignedToUserId\":null}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.assignedToUserId").isEmpty());

        mockMvc.perform(patch("/api/runs/" + runId + "/rca/" + planId + "/assign")
                        .header("Authorization", "Bearer " + qaToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"assignedToUserId\":" + uiDevId + "}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.rcaPlans[0].assignedToUserId").value(uiDevId));

        mockMvc.perform(post("/api/rca/" + planId + "/approve")
                        .header("Authorization", "Bearer " + qaToken))
                .andExpect(status().isForbidden());

        String uiDevToken = loginAndGetToken("uidev@test.local", "Secret123!");
        mockMvc.perform(get("/api/runs?assignedToMe=true")
                        .header("Authorization", "Bearer " + uiDevToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].id").value(runId));

        // Scoped developer view: UI Dev only sees the 1 bug/test assigned to them, not unrelated tests
        mockMvc.perform(get("/api/runs/" + runId)
                        .header("Authorization", "Bearer " + uiDevToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.testCases.length()").value(1))
                .andExpect(jsonPath("$.rcaPlans.length()").value(1));

        // Regenerating RCA as assigned developer updates the existing PENDING plan in place (no duplicate plans)
        mockMvc.perform(post("/api/runs/" + runId + "/rca/request")
                        .header("Authorization", "Bearer " + uiDevToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"extraGuidance\":\"Check local controller mapping\"}"))
                .andExpect(status().isOk());

        JsonNode refinedJson = null;
        for (int i = 0; i < 40; i++) {
            MvcResult poll = mockMvc.perform(get("/api/runs/" + runId)
                            .header("Authorization", "Bearer " + uiDevToken))
                    .andExpect(status().isOk())
                    .andReturn();
            refinedJson = objectMapper.readTree(poll.getResponse().getContentAsString());
            if ("RCA_PENDING".equals(refinedJson.get("status").asText())
                    && refinedJson.get("rcaPlans").get(0).get("rootCauseSummary").asText().contains("Check local controller mapping")) {
                break;
            }
            Thread.sleep(150);
        }
        assertThat(refinedJson).isNotNull();
        assertThat(refinedJson.get("rcaPlans").size()).isEqualTo(1);
        assertThat(refinedJson.get("rcaPlans").get(0).get("id").asLong()).isEqualTo(planId);
        assertThat(refinedJson.get("rcaPlans").get(0).get("assignedToUserId").asLong()).isEqualTo(uiDevId);

        // Another engineer (Backend Dev) not assigned to this run gets empty list and 403 on run detail
        String devMgrToken = loginAndGetToken("devmgr@test.local", "Secret123!");
        mockMvc.perform(post("/api/manager/team")
                        .header("Authorization", "Bearer " + devMgrToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Backend Dev","email":"bedev@test.local","password":"Secret123!"}
                                """))
                .andExpect(status().isCreated());
        String beDevToken = loginAndGetToken("bedev@test.local", "Secret123!");
        mockMvc.perform(get("/api/runs")
                        .header("Authorization", "Bearer " + beDevToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(0));
        mockMvc.perform(get("/api/runs/" + runId)
                        .header("Authorization", "Bearer " + beDevToken))
                .andExpect(status().isForbidden());
        MvcResult reverifyRes = mockMvc.perform(post("/api/rca/" + planId + "/approve")
                        .header("Authorization", "Bearer " + uiDevToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.runType").value("REVERIFY"))
                .andExpect(jsonPath("$.parentRunId").value(runId))
                .andReturn();
        long reverifyId = objectMapper.readTree(reverifyRes.getResponse().getContentAsString()).get("id").asLong();

        JsonNode reverifyFinal = null;
        for (int i = 0; i < 40; i++) {
            MvcResult poll = mockMvc.perform(get("/api/runs/" + reverifyId)
                            .header("Authorization", "Bearer " + uiDevToken))
                    .andExpect(status().isOk())
                    .andReturn();
            reverifyFinal = objectMapper.readTree(poll.getResponse().getContentAsString());
            String st = reverifyFinal.get("status").asText();
            if ("REPORT_READY".equals(st) || "COMPLETED".equals(st)) {
                break;
            }
            Thread.sleep(150);
        }
        assertThat(reverifyFinal).isNotNull();
        assertThat(reverifyFinal.get("status").asText()).isIn("REPORT_READY", "COMPLETED");

        // Before re-verify passes (against offline test URL), fixedFailedCases remains 0 and openFailedCases is 1
        mockMvc.perform(get("/api/runs")
                        .param("jiraId", "DEMO-101")
                        .header("Authorization", "Bearer " + qaToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(1))
                .andExpect(jsonPath("$.content[0].fixRollup.totalReverifies").value(1))
                .andExpect(jsonPath("$.content[0].fixRollup.pendingRcaPlans").value(0))
                .andExpect(jsonPath("$.content[0].fixRollup.fixedFailedCases").value(0))
                .andExpect(jsonPath("$.content[0].fixRollup.openFailedCases").value(1));

        // Once the re-verify run passes TC-BE-01, distinct fixedFailedCases updates to 1 and openFailedCases drops to 0
        agentCallbackService.recordReport(
                reverifyId,
                new ReportCallbackRequest(
                        "Re-verification passed after fix",
                        List.of(new ExecutionResultItem("TC-BE-01", TestCaseStatus.PASSED, 25L, null, null, null, null, null))
                )
        );
        mockMvc.perform(get("/api/runs")
                        .param("jiraId", "DEMO-101")
                        .header("Authorization", "Bearer " + qaToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].fixRollup.fixedFailedCases").value(1))
                .andExpect(jsonPath("$.content[0].fixRollup.openFailedCases").value(0));

        mockMvc.perform(get("/api/runs/" + runId + "/reverify-runs")
                        .param("search", "uidev")
                        .header("Authorization", "Bearer " + qaToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(1))
                .andExpect(jsonPath("$.content[0].assignedToName").value("UI Dev"))
                .andExpect(jsonPath("$.content[0].assignedToEmail").value("uidev@test.local"));

        // Re-running DEMO-101 keeps 1 primary story row (showing latest run) while exposing 2 attempts
        MvcResult rerunRes = mockMvc.perform(post("/api/runs")
                        .header("Authorization", "Bearer " + qaToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"projectId\":" + projectId + ",\"jiraId\":\"DEMO-101\"}"))
                .andExpect(status().isCreated())
                .andReturn();
        long rerunId = objectMapper.readTree(rerunRes.getResponse().getContentAsString()).get("id").asLong();

        mockMvc.perform(get("/api/runs")
                        .param("jiraId", "DEMO-101")
                        .header("Authorization", "Bearer " + qaToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(1))
                .andExpect(jsonPath("$.content[0].id").value(rerunId))
                .andExpect(jsonPath("$.content[0].attemptCount").value(2));

        mockMvc.perform(get("/api/runs/" + rerunId + "/attempts")
                        .header("Authorization", "Bearer " + qaToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(2));

        // Wait for rerunId test generation and assert TC-BE-01 assignee carried forward automatically
        JsonNode rerunCasesJson = null;
        for (int i = 0; i < 40; i++) {
            MvcResult poll = mockMvc.perform(get("/api/runs/" + rerunId)
                            .header("Authorization", "Bearer " + qaToken))
                    .andExpect(status().isOk())
                    .andReturn();
            rerunCasesJson = objectMapper.readTree(poll.getResponse().getContentAsString());
            if ("AWAITING_SELECTION".equals(rerunCasesJson.get("status").asText())) {
                break;
            }
            Thread.sleep(150);
        }
        assertThat(rerunCasesJson).isNotNull();
        assertThat(rerunCasesJson.get("testCases").get(0).get("assignedToUserId").asLong()).isEqualTo(uiDevId);
        long rerunFirstCaseId = rerunCasesJson.get("testCases").get(0).get("id").asLong();

        // Execute TC-BE-01 on rerunId, generate a PENDING RCA, then start a 3rd run and verify both assignee & PENDING RCA carry forward
        mockMvc.perform(put("/api/runs/" + rerunId + "/test-cases/selection")
                        .header("Authorization", "Bearer " + qaToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"selectedTestCaseIds\":[" + rerunFirstCaseId + "]}"))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/runs/" + rerunId + "/execute")
                        .header("Authorization", "Bearer " + qaToken))
                .andExpect(status().isOk());
        for (int i = 0; i < 40; i++) {
            MvcResult poll = mockMvc.perform(get("/api/runs/" + rerunId)
                            .header("Authorization", "Bearer " + qaToken))
                    .andExpect(status().isOk())
                    .andReturn();
            String st = objectMapper.readTree(poll.getResponse().getContentAsString()).get("status").asText();
            if ("REPORT_READY".equals(st) || "COMPLETED".equals(st)) {
                break;
            }
            Thread.sleep(150);
        }
        mockMvc.perform(post("/api/runs/" + rerunId + "/rca/request")
                        .header("Authorization", "Bearer " + qaToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"testCaseIds\":[" + rerunFirstCaseId + "]}"))
                .andExpect(status().isOk());
        for (int i = 0; i < 40; i++) {
            MvcResult poll = mockMvc.perform(get("/api/runs/" + rerunId)
                            .header("Authorization", "Bearer " + qaToken))
                    .andExpect(status().isOk())
                    .andReturn();
            JsonNode tree = objectMapper.readTree(poll.getResponse().getContentAsString());
            if ("RCA_PENDING".equals(tree.get("status").asText()) && tree.get("rcaPlans").size() > 0) {
                break;
            }
            Thread.sleep(150);
        }

        MvcResult rerun2Res = mockMvc.perform(post("/api/runs")
                        .header("Authorization", "Bearer " + qaToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"projectId\":" + projectId + ",\"jiraId\":\"DEMO-101\"}"))
                .andExpect(status().isCreated())
                .andReturn();
        long rerun2Id = objectMapper.readTree(rerun2Res.getResponse().getContentAsString()).get("id").asLong();
        JsonNode rerun2Cases = null;
        for (int i = 0; i < 40; i++) {
            MvcResult poll = mockMvc.perform(get("/api/runs/" + rerun2Id)
                            .header("Authorization", "Bearer " + qaToken))
                    .andExpect(status().isOk())
                    .andReturn();
            rerun2Cases = objectMapper.readTree(poll.getResponse().getContentAsString());
            if ("AWAITING_SELECTION".equals(rerun2Cases.get("status").asText())) {
                break;
            }
            Thread.sleep(150);
        }
        assertThat(rerun2Cases).isNotNull();
        long rerun2FirstCaseId = rerun2Cases.get("testCases").get(0).get("id").asLong();
        mockMvc.perform(put("/api/runs/" + rerun2Id + "/test-cases/selection")
                        .header("Authorization", "Bearer " + qaToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"selectedTestCaseIds\":[" + rerun2FirstCaseId + "]}"))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/runs/" + rerun2Id + "/execute")
                        .header("Authorization", "Bearer " + qaToken))
                .andExpect(status().isOk());

        JsonNode carriedJson = null;
        for (int i = 0; i < 40; i++) {
            MvcResult poll = mockMvc.perform(get("/api/runs/" + rerun2Id)
                            .header("Authorization", "Bearer " + qaToken))
                    .andExpect(status().isOk())
                    .andReturn();
            carriedJson = objectMapper.readTree(poll.getResponse().getContentAsString());
            if ("RCA_PENDING".equals(carriedJson.get("status").asText())) {
                break;
            }
            Thread.sleep(150);
        }
        assertThat(carriedJson).isNotNull();
        assertThat(carriedJson.get("status").asText()).isEqualTo("RCA_PENDING");
        assertThat(carriedJson.get("rcaPlans").size()).isEqualTo(1);
        assertThat(carriedJson.get("rcaPlans").get(0).get("assignedToUserId").asLong()).isEqualTo(uiDevId);

        // Guardrail: closing with open unverified failures requires a closing note
        mockMvc.perform(post("/api/runs/" + rerun2Id + "/close")
                        .header("Authorization", "Bearer " + qaToken))
                .andExpect(status().isBadRequest());

        mockMvc.perform(post("/api/runs/" + rerun2Id + "/close")
                        .header("Authorization", "Bearer " + qaToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"note\":\"Deferred to next sprint\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CLOSED"))
                .andExpect(jsonPath("$.closeNote").value("Deferred to next sprint"))
                .andExpect(jsonPath("$.closedByName").value("QA Tester"));

        mockMvc.perform(get("/api/runs")
                        .param("jiraId", "DEMO-101")
                        .param("status", "CLOSED")
                        .header("Authorization", "Bearer " + qaToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(1))
                .andExpect(jsonPath("$.content[0].status").value("CLOSED"));

        // Re-opening restores RCA_PENDING when pending RCAs exist and clears closure audit fields
        mockMvc.perform(post("/api/runs/" + rerun2Id + "/reopen")
                        .header("Authorization", "Bearer " + qaToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("RCA_PENDING"))
                .andExpect(jsonPath("$.closedByName").doesNotExist());

        // A run whose failed test cases all passed re-verification closes cleanly with no note required
        mockMvc.perform(post("/api/runs/" + runId + "/close")
                        .header("Authorization", "Bearer " + qaToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CLOSED"))
                .andExpect(jsonPath("$.closedByName").value("QA Tester"));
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
