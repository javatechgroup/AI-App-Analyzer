package com.aianalyzer.service;

import com.aianalyzer.bridge.RunExecutionCommand;
import com.aianalyzer.bridge.RunExecutionCommand.SelectedTestItem;
import com.aianalyzer.domain.JiraMode;
import com.aianalyzer.domain.Project;
import com.aianalyzer.domain.RunEvent;
import com.aianalyzer.domain.RunStatus;
import com.aianalyzer.domain.RunType;
import com.aianalyzer.domain.TestCase;
import com.aianalyzer.domain.TestRun;
import com.aianalyzer.domain.User;
import com.aianalyzer.dto.CallbackDto.ProgressCallbackRequest;
import com.aianalyzer.dto.RunDto.AssignRunRequest;
import com.aianalyzer.dto.RunDto.CloseRunRequest;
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
import java.time.Instant;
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

        if (issue.assigneeEmail() != null) {
            userRepository.findByEmailIgnoreCase(issue.assigneeEmail())
                    .filter(User::isActive)
                    .ifPresent(assignee -> {
                        run.setAssignedToUserId(assignee.getId());
                        run.setAssignedDepartment(assignee.getDepartment());
                    });
        }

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
    public void assignRun(Long runId, AssignRunRequest request) {
        TestRun run = testRunRepository.findById(runId)
                .orElseThrow(() -> new NotFoundException("Test run not found: " + runId));
        String assignedLabel = "Team Queue";
        if (request.assignedToUserId() != null) {
            User target = userRepository.findById(request.assignedToUserId())
                    .orElseThrow(() -> new NotFoundException("Assignee user not found: " + request.assignedToUserId()));
            run.setAssignedToUserId(target.getId());
            run.setAssignedDepartment(request.assignedDepartment() != null ? request.assignedDepartment() : target.getDepartment());
            assignedLabel = target.getName() + " (" + target.getRole() + ")";
        } else {
            run.setAssignedToUserId(null);
            run.setAssignedDepartment(request.assignedDepartment());
            if (request.assignedDepartment() != null) {
                assignedLabel = request.assignedDepartment().name() + " Queue";
            }
        }
        testRunRepository.save(run);
        runEventRepository.save(new RunEvent(runId, "RUN_ASSIGNED", "DONE", "Run assigned to " + assignedLabel));
    }

    @Transactional
    public void setPinned(Long runId, PinRunRequest request) {
        TestRun run = testRunRepository.findById(runId)
                .orElseThrow(() -> new NotFoundException("Test run not found: " + runId));
        run.setPinned(request.pinned());
        testRunRepository.save(run);
    }

    @Transactional
    public void closeRun(
            AuthenticatedUser actor,
            Long runId,
            CloseRunRequest request,
            int openFailedCases
    ) {
        TestRun run = testRunRepository.findById(runId)
                .orElseThrow(() -> new NotFoundException("Test run not found: " + runId));
        if (run.getRunType() != RunType.INITIAL) {
            throw new BadRequestException("Only parent analysis runs can be marked fixed and closed");
        }
        if (run.getStatus() == RunStatus.CLOSED) {
            return;
        }
        if (run.getStatus() != RunStatus.COMPLETED
                && run.getStatus() != RunStatus.REPORT_READY
                && run.getStatus() != RunStatus.RCA_PENDING) {
            throw new BadRequestException("Cannot close run in status " + run.getStatus());
        }
        String note = request != null && request.note() != null && !request.note().isBlank()
                ? request.note().trim()
                : null;
        if (openFailedCases > 0 && note == null) {
            throw new BadRequestException(
                    openFailedCases + " failed test(s) still need fix verification. Verify all fixes or provide a closing note."
            );
        }

        User closer = userRepository.findById(actor.id()).orElse(null);
        String closerName = closer != null ? closer.getName() : actor.email();

        run.setStatus(RunStatus.CLOSED);
        run.setClosedByUserId(actor.id());
        run.setClosedAt(Instant.now());
        run.setCloseNote(note);
        testRunRepository.save(run);

        String message = openFailedCases == 0
                ? "All issues verified fixed & run closed by " + closerName
                : "Run closed with " + openFailedCases + " open failure(s) by " + closerName + " — Note: " + note;
        runEventRepository.save(new RunEvent(runId, "QA_CLOSED", "DONE", message));
    }

    @Transactional
    public void reopenRun(AuthenticatedUser actor, Long runId, boolean hasPendingRca) {
        TestRun run = testRunRepository.findById(runId)
                .orElseThrow(() -> new NotFoundException("Test run not found: " + runId));
        if (run.getStatus() != RunStatus.CLOSED) {
            throw new BadRequestException("Only CLOSED runs can be re-opened");
        }
        User actorUser = userRepository.findById(actor.id()).orElse(null);
        String actorName = actorUser != null ? actorUser.getName() : actor.email();

        run.setStatus(hasPendingRca ? RunStatus.RCA_PENDING : RunStatus.COMPLETED);
        run.setClosedByUserId(null);
        run.setClosedAt(null);
        run.setCloseNote(null);
        testRunRepository.save(run);

        runEventRepository.save(new RunEvent(runId, "QA_REOPENED", "DONE", "Run re-opened by " + actorName));
    }

    private void validateDirectory(String repoPath) {
        Path path = Path.of(repoPath);
        if (!Files.exists(path) || !Files.isDirectory(path)) {
            throw new BadRequestException("Local source code folder does not exist: " + repoPath);
        }
    }
}
