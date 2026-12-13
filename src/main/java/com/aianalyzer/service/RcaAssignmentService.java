package com.aianalyzer.service;

import com.aianalyzer.domain.ApprovalStatus;
import com.aianalyzer.domain.Department;
import com.aianalyzer.domain.RcaPlan;
import com.aianalyzer.domain.Role;
import com.aianalyzer.domain.RunEvent;
import com.aianalyzer.domain.TestCase;
import com.aianalyzer.domain.TestCategory;
import com.aianalyzer.domain.User;
import com.aianalyzer.dto.RcaDto.AssignRcaPlanRequest;
import com.aianalyzer.dto.RcaDto.AssignTestCaseRequest;
import com.aianalyzer.exception.BadRequestException;
import com.aianalyzer.exception.NotFoundException;
import com.aianalyzer.repository.RcaPlanRepository;
import com.aianalyzer.repository.RunEventRepository;
import com.aianalyzer.repository.TestCaseRepository;
import com.aianalyzer.repository.UserRepository;
import com.aianalyzer.security.AuthenticatedUser;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Handles assigning individual RCA bug plans to specific developers or departments.
 */
@Service
public class RcaAssignmentService {

    private final RcaPlanRepository rcaPlanRepository;
    private final TestCaseRepository testCaseRepository;
    private final UserRepository userRepository;
    private final RunEventRepository runEventRepository;
    private final SseEmitterRegistry sseEmitterRegistry;

    public RcaAssignmentService(
            RcaPlanRepository rcaPlanRepository,
            TestCaseRepository testCaseRepository,
            UserRepository userRepository,
            RunEventRepository runEventRepository,
            SseEmitterRegistry sseEmitterRegistry
    ) {
        this.rcaPlanRepository = rcaPlanRepository;
        this.testCaseRepository = testCaseRepository;
        this.userRepository = userRepository;
        this.runEventRepository = runEventRepository;
        this.sseEmitterRegistry = sseEmitterRegistry;
    }

    /**
     * Assigns or unassigns a single RCA plan to an engineer or team queue, syncing its linked test case.
     */
    @Transactional
    public void assignPlan(
            AuthenticatedUser actor,
            Long runId,
            Long planId,
            AssignRcaPlanRequest request
    ) {
        RcaPlan plan = rcaPlanRepository.findById(planId)
                .orElseThrow(() -> new NotFoundException("RCA plan not found: " + planId));
        if (!plan.getRunId().equals(runId)) {
            throw new NotFoundException("RCA plan " + planId + " does not belong to run " + runId);
        }

        ResolvedAssignee resolved = resolveAssignee(request.assignedToUserId(), request.assignedDepartment(), plan.getAssignedDepartment());
        plan.setAssignedToUserId(resolved.userId());
        plan.setAssignedDepartment(resolved.department());
        rcaPlanRepository.save(plan);
        syncTestCaseFromPlan(plan, resolved);

        String codeLabel = plan.getTestCaseCode() != null ? plan.getTestCaseCode() : ("Plan #" + plan.getId());
        recordAssignmentEvent(runId, "RCA_ASSIGNED",
                actor.name() + " assigned " + codeLabel + " to " + resolved.label());
    }

    /**
     * Assigns a single failed test case directly on Tests & Evidence, syncing any pending RCA plan.
     */
    @Transactional
    public void assignTestCase(
            AuthenticatedUser actor,
            Long runId,
            Long testCaseId,
            AssignTestCaseRequest request
    ) {
        TestCase tc = testCaseRepository.findById(testCaseId)
                .orElseThrow(() -> new NotFoundException("Test case not found: " + testCaseId));
        if (!tc.getRunId().equals(runId)) {
            throw new NotFoundException("Test case " + testCaseId + " does not belong to run " + runId);
        }

        Department fallbackDept = defaultDepartmentForCategory(tc.getCategory());
        ResolvedAssignee resolved = resolveAssignee(request.assignedToUserId(), request.assignedDepartment(), fallbackDept);
        tc.setAssignedToUserId(resolved.userId());
        tc.setAssignedDepartment(resolved.department());
        testCaseRepository.save(tc);
        syncPendingPlansFromTestCase(tc, resolved);

        recordAssignmentEvent(runId, "TEST_CASE_ASSIGNED",
                actor.name() + " assigned " + tc.getCode() + " to " + resolved.label());
    }

    private ResolvedAssignee resolveAssignee(Long userId, Department requestedDept, Department currentDept) {
        if (userId != null) {
            User target = userRepository.findById(userId)
                    .orElseThrow(() -> new NotFoundException("Assignee user not found: " + userId));
            if (target.getRole() == Role.ADMIN) {
                throw new BadRequestException("Cannot assign a bug to an ADMIN user");
            }
            Department dept = requestedDept != null ? requestedDept : target.getDepartment();
            return new ResolvedAssignee(target.getId(), dept, target.getName() + " (" + dept + ")");
        }
        Department dept = requestedDept != null ? requestedDept : currentDept;
        String label = dept != null ? dept.name() + " Queue" : "Team Queue";
        return new ResolvedAssignee(null, dept, label);
    }

    private void syncTestCaseFromPlan(RcaPlan plan, ResolvedAssignee resolved) {
        if (plan.getTestCaseId() == null) {
            return;
        }
        testCaseRepository.findById(plan.getTestCaseId()).ifPresent(tc -> {
            tc.setAssignedToUserId(resolved.userId());
            tc.setAssignedDepartment(resolved.department());
            testCaseRepository.save(tc);
        });
    }

    private void syncPendingPlansFromTestCase(TestCase tc, ResolvedAssignee resolved) {
        List<RcaPlan> matched = rcaPlanRepository.findByRunIdOrderByIdDesc(tc.getRunId()).stream()
                .filter(p -> p.getApprovalStatus() == ApprovalStatus.PENDING)
                .filter(p -> tc.getId().equals(p.getTestCaseId()) || tc.getCode().equalsIgnoreCase(p.getTestCaseCode()))
                .toList();
        if (matched.isEmpty()) {
            return;
        }
        for (RcaPlan plan : matched) {
            plan.setAssignedToUserId(resolved.userId());
            plan.setAssignedDepartment(resolved.department());
        }
        rcaPlanRepository.saveAll(matched);
    }

    private Department defaultDepartmentForCategory(TestCategory category) {
        return switch (category) {
            case FRONTEND -> Department.UI;
            case BACKEND -> Department.DEV;
            case SECURITY -> Department.SECURITY;
        };
    }

    private record ResolvedAssignee(Long userId, Department department, String label) {
    }

    /**
     * Auto-routes unassigned pending RCA plans on a run to active engineers in their matching department.
     */
    @Transactional
    public void autoRoutePendingPlans(AuthenticatedUser actor, Long runId) {
        List<RcaPlan> plans = rcaPlanRepository.findByRunIdOrderByIdDesc(runId);
        if (plans.isEmpty()) {
            throw new BadRequestException("No RCA plans exist for run " + runId);
        }

        Map<Department, User> defaultEngineerByDept = indexDefaultEngineers();
        List<RcaPlan> updated = new ArrayList<>();
        for (RcaPlan plan : plans) {
            if (plan.getApprovalStatus() != ApprovalStatus.PENDING || plan.getAssignedToUserId() != null) {
                continue;
            }
            Department dept = resolveDepartment(plan);
            User engineer = defaultEngineerByDept.get(dept);
            if (engineer != null) {
                plan.setAssignedDepartment(dept);
                plan.setAssignedToUserId(engineer.getId());
                updated.add(plan);
            }
        }

        if (!updated.isEmpty()) {
            rcaPlanRepository.saveAll(updated);
        }
        recordAssignmentEvent(runId, "RCA_AUTO_ROUTED",
                actor.name() + " auto-routed " + updated.size() + " bug plan(s) to matching department engineers");
    }

    private Map<Department, User> indexDefaultEngineers() {
        Map<Department, User> byDept = new EnumMap<>(Department.class);
        List<User> activeUsers = userRepository.findByActiveTrue(Pageable.unpaged()).getContent();
        for (User user : activeUsers) {
            if (user.getRole().isEngineer()) {
                byDept.putIfAbsent(user.getDepartment(), user);
            }
        }
        return byDept;
    }

    private Department resolveDepartment(RcaPlan plan) {
        if (plan.getAssignedDepartment() != null) {
            return plan.getAssignedDepartment();
        }
        String code = plan.getTestCaseCode() != null ? plan.getTestCaseCode().toUpperCase() : "";
        if (code.contains("-FE-")) {
            return Department.UI;
        }
        if (code.contains("-SEC-")) {
            return Department.SECURITY;
        }
        return Department.DEV;
    }

    private void recordAssignmentEvent(Long runId, String stage, String message) {
        RunEvent saved = runEventRepository.save(new RunEvent(runId, stage, "DONE", message));
        sseEmitterRegistry.publish(runId, "progress", Map.of(
                "id", saved.getId(),
                "stage", saved.getStage(),
                "status", saved.getStatus(),
                "message", saved.getMessage(),
                "createdAt", saved.getCreatedAt().toString()
        ));
    }
}
