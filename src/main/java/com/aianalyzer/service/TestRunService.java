package com.aianalyzer.service;

import com.aianalyzer.bridge.RunExecutionCommand;
import com.aianalyzer.bridge.RunExecutionCommand.SelectedTestItem;
import com.aianalyzer.domain.JiraMode;
import com.aianalyzer.domain.Project;
import com.aianalyzer.domain.RunEvent;
import com.aianalyzer.domain.RunStatus;
import com.aianalyzer.domain.RunType;
import com.aianalyzer.domain.TestCase;
import com.aianalyzer.domain.TestCaseStatus;
import com.aianalyzer.domain.TestRun;
import com.aianalyzer.domain.User;
import com.aianalyzer.dto.CallbackDto.ProgressCallbackRequest;
import com.aianalyzer.dto.RunDto.PinRunRequest;
import com.aianalyzer.dto.RunDto.StartRunRequest;
import com.aianalyzer.dto.RunDto.UpdateTestSelectionRequest;
import com.aianalyzer.exception.BadRequestException;
import com.aianalyzer.exception.NotFoundException;
import com.aianalyzer.jira.JiraIssuePayload;
import com.aianalyzer.repository.ProjectRepository;
import com.aianalyzer.repository.RunEventRepository;
import com.aianalyzer.repository.TestCaseRepository;
import com.aianalyzer.repository.TestRunRepository;
import com.aianalyzer.repository.UserRepository;
import com.aianalyzer.security.AuthenticatedUser;
import com.aianalyzer.security.CallbackTokenService;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class TestRunService {

    public record CreatedRunHandle(
            Long runId,
            String jiraId,
            String jiraTitle,
            String jiraDescription,
            String localRepoPath,
            String appBaseUrl,
            String rawCallbackToken
    ) {
    }

    public record PreparedExecutionHandle(
            RunExecutionCommand command,
            ProgressCallbackRequest initialProgress
    ) {
    }

    private final TestRunRepository testRunRepository;
    private final ProjectRepository projectRepository;
    private final RunEventRepository runEventRepository;
    private final TestCaseRepository testCaseRepository;
    private final UserRepository userRepository;
    private final JiraIssueService jiraIssueService;
    private final CallbackTokenService callbackTokenService;

    public TestRunService(
            TestRunRepository testRunRepository,
            ProjectRepository projectRepository,
            RunEventRepository runEventRepository,
            TestCaseRepository testCaseRepository,
            UserRepository userRepository,
            JiraIssueService jiraIssueService,
            CallbackTokenService callbackTokenService
    ) {
        this.testRunRepository = testRunRepository;
        this.projectRepository = projectRepository;
        this.runEventRepository = runEventRepository;
        this.testCaseRepository = testCaseRepository;
        this.userRepository = userRepository;
        this.jiraIssueService = jiraIssueService;
        this.callbackTokenService = callbackTokenService;
    }

    @Transactional
    public CreatedRunHandle createRunRecord(AuthenticatedUser currentUser, StartRunRequest request) {
        Project project = projectRepository.findById(request.projectId())
                .orElseThrow(() -> new NotFoundException("Project not found: " + request.projectId()));

        String repoPath = request.localRepoPathOverride() != null && !request.localRepoPathOverride().isBlank()
                ? request.localRepoPathOverride().trim()
                : project.getLocalRepoPath();
        validateDirectory(repoPath);

        JiraIssuePayload issue = jiraIssueService.resolveIssue(project, request);
        String rawCallbackToken = callbackTokenService.generateRawToken();

        TestRun run = new TestRun();
        run.setProjectId(project.getId());
        run.setJiraId(issue.jiraId());
        run.setJiraTitle(issue.title());
        run.setJiraDescription(issue.description());
        run.setJiraAssigneeEmail(issue.assigneeEmail());
        run.setLocalRepoPath(repoPath);
        run.setRunType(RunType.INITIAL);
        run.setStatus(RunStatus.QUEUED);
        run.setCallbackTokenHash(callbackTokenService.hashToken(rawCallbackToken));
        run.setTriggeredBy(currentUser.id());

        TestRun saved = testRunRepository.save(run);
        String sourceLabel = project.getJiraMode() == JiraMode.MOCK ? "Mock Jira" : "Live Jira";
        runEventRepository.save(new RunEvent(
                saved.getId(),
                "FETCHING_JIRA",
                "DONE",
                "Fetched " + saved.getJiraId() + " (" + saved.getJiraTitle() + ") via " + sourceLabel
        ));
        runEventRepository.save(new RunEvent(
                saved.getId(),
                "QUEUED",
                "IN_PROGRESS",
                "Run queued for local AI Manager Agent dispatch"
        ));

        return new CreatedRunHandle(
                saved.getId(),
                saved.getJiraId(),
                saved.getJiraTitle(),
                saved.getJiraDescription(),
                saved.getLocalRepoPath(),
                project.getAppBaseUrl(),
                rawCallbackToken
        );
    }

    @Transactional
    public void updateTestSelection(Long runId, UpdateTestSelectionRequest request) {
        if (!testRunRepository.existsById(runId)) {
            throw new NotFoundException("Test run not found: " + runId);
        }
        Set<Long> selectedIds = new HashSet<>(request.selectedTestCaseIds());
        List<TestCase> cases = testCaseRepository.findByRunIdOrderByIdAsc(runId);
        for (TestCase tc : cases) {
            tc.setSelected(selectedIds.contains(tc.getId()));
        }
        testCaseRepository.saveAll(cases);
    }

    @Transactional
    public PreparedExecutionHandle prepareExecution(Long runId, String callbackBaseUrl) {
        TestRun run = testRunRepository.findById(runId)
                .orElseThrow(() -> new NotFoundException("Test run not found: " + runId));
        Project project = projectRepository.findById(run.getProjectId())
                .orElseThrow(() -> new NotFoundException("Project not found: " + run.getProjectId()));

        List<SelectedTestItem> selectedItems = testCaseRepository.findByRunIdOrderByIdAsc(runId).stream()
                .filter(TestCase::isSelected)
                .map(tc -> new SelectedTestItem(tc.getCode(), tc.getCategory(), tc.getTitle(), tc.getExpectedResult()))
                .toList();
        if (selectedItems.isEmpty()) {
            throw new BadRequestException("Select at least one test case before starting execution");
        }

        String rawToken = callbackTokenService.generateRawToken();
        run.setCallbackTokenHash(callbackTokenService.hashToken(rawToken));
        testRunRepository.save(run);

        RunExecutionCommand command = new RunExecutionCommand(
                run.getId(),
                run.getJiraId(),
                run.getJiraTitle(),
                run.getLocalRepoPath(),
                project.getAppBaseUrl(),
                callbackBaseUrl,
                rawToken,
                selectedItems
        );
        ProgressCallbackRequest progress = new ProgressCallbackRequest(
                "EXECUTION_CONFIRMED",
                "IN_PROGRESS",
                "Confirmed " + selectedItems.size() + " selected test cases — executing Backend & Playwright suites",
                RunStatus.RUNNING.name()
        );
        return new PreparedExecutionHandle(command, progress);
    }

    @Transactional
    public void setPinned(Long runId, PinRunRequest request) {
        TestRun run = testRunRepository.findById(runId)
                .orElseThrow(() -> new NotFoundException("Test run not found: " + runId));
        run.setPinned(request.pinned());
        testRunRepository.save(run);
    }

    @Transactional
    public RunExecutionCommand prepareTestCaseReverify(
            AuthenticatedUser actor,
            Long runId,
            Long testCaseId,
            String callbackBaseUrl
    ) {
        TestRun run = testRunRepository.findById(runId)
                .orElseThrow(() -> new NotFoundException("Test run not found: " + runId));
        if (run.getRunType() != RunType.INITIAL) {
            throw new BadRequestException("Per-case re-verify can only be triggered from a parent INITIAL run");
        }
        if (run.getStatus() == RunStatus.QUEUED
                || run.getStatus() == RunStatus.ANALYZING
                || run.getStatus() == RunStatus.AWAITING_SELECTION
                || run.getStatus() == RunStatus.RUNNING
                || run.getStatus() == RunStatus.FIXING) {
            throw new BadRequestException("Wait for active run execution/analysis to finish before re-verifying");
        }

        TestCase sourceCase = testCaseRepository.findById(testCaseId)
                .orElseThrow(() -> new NotFoundException("Test case not found: " + testCaseId));
        if (!sourceCase.getRunId().equals(runId)) {
            throw new NotFoundException("Test case " + testCaseId + " does not belong to run " + runId);
        }

        Project project = projectRepository.findById(run.getProjectId())
                .orElseThrow(() -> new NotFoundException("Project not found: " + run.getProjectId()));
        User actorUser = userRepository.findById(actor.id()).orElse(null);
        String actorName = actorUser != null ? actorUser.getName() : actor.email();

        String rawToken = callbackTokenService.generateRawToken();
        TestRun reverify = new TestRun();
        reverify.setProjectId(run.getProjectId());
        reverify.setJiraId(run.getJiraId());
        reverify.setJiraTitle(run.getJiraTitle());
        reverify.setJiraDescription(run.getJiraDescription());
        reverify.setJiraAssigneeEmail(run.getJiraAssigneeEmail());
        reverify.setLocalRepoPath(run.getLocalRepoPath());
        reverify.setRunType(RunType.REVERIFY);
        reverify.setParentRunId(run.getId());
        reverify.setStatus(RunStatus.RUNNING);
        reverify.setCallbackTokenHash(callbackTokenService.hashToken(rawToken));
        reverify.setTriggeredBy(actor.id());
        reverify.setTotalCount(1);
        TestRun savedReverify = testRunRepository.save(reverify);

        testCaseRepository.save(cloneCaseForReverify(sourceCase, savedReverify.getId()));

        runEventRepository.save(new RunEvent(
                runId,
                "REVERIFY_TRIGGERED",
                "IN_PROGRESS",
                actorName + " triggered re-verify #" + savedReverify.getId() + " for " + sourceCase.getCode()
        ));
        runEventRepository.save(new RunEvent(
                savedReverify.getId(),
                "REVERIFY_CREATED",
                "IN_PROGRESS",
                "Targeted re-verification of " + sourceCase.getCode() + " started by " + actorName
        ));

        return new RunExecutionCommand(
                savedReverify.getId(),
                savedReverify.getJiraId(),
                savedReverify.getJiraTitle(),
                savedReverify.getLocalRepoPath(),
                project.getAppBaseUrl(),
                callbackBaseUrl,
                rawToken,
                List.of(new SelectedTestItem(
                        sourceCase.getCode(),
                        sourceCase.getCategory(),
                        sourceCase.getTitle(),
                        sourceCase.getExpectedResult()
                ))
        );
    }

    private TestCase cloneCaseForReverify(TestCase src, Long reverifyRunId) {
        TestCase copy = new TestCase();
        copy.setRunId(reverifyRunId);
        copy.setCode(src.getCode());
        copy.setCategory(src.getCategory());
        copy.setTitle(src.getTitle());
        copy.setPreconditions(src.getPreconditions());
        copy.setStepsJson(src.getStepsJson());
        copy.setExpectedResult(src.getExpectedResult());
        copy.setSelected(true);
        copy.setStatus(TestCaseStatus.PENDING);
        return copy;
    }

    private void validateDirectory(String repoPath) {
        Path path = Path.of(repoPath);
        if (!Files.exists(path) || !Files.isDirectory(path)) {
            throw new BadRequestException("Local source code folder does not exist: " + repoPath);
        }
    }
}
