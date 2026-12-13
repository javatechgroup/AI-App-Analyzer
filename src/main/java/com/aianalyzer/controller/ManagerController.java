package com.aianalyzer.controller;

import com.aianalyzer.dto.UserDto.CreateTeamMemberRequest;
import com.aianalyzer.dto.UserDto.UpdateTeamMemberRequest;
import com.aianalyzer.dto.UserDto.UserResponse;
import com.aianalyzer.security.AuthenticatedUser;
import com.aianalyzer.service.UserHierarchyService;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/manager/team")
@PreAuthorize("hasRole('MANAGER')")
public class ManagerController {

    private final UserHierarchyService userHierarchyService;

    public ManagerController(UserHierarchyService userHierarchyService) {
        this.userHierarchyService = userHierarchyService;
    }

    @GetMapping
    public Page<UserResponse> listTeam(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @PageableDefault(size = 50, sort = "createdAt", direction = Sort.Direction.DESC) Pageable pageable
    ) {
        return userHierarchyService.listTeamMembers(currentUser, pageable);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public UserResponse createTeamMember(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @Valid @RequestBody CreateTeamMemberRequest request
    ) {
        return userHierarchyService.createTeamMember(currentUser, request);
    }

    @PutMapping("/{memberId}")
    public UserResponse updateTeamMember(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @PathVariable Long memberId,
            @Valid @RequestBody UpdateTeamMemberRequest request
    ) {
        return userHierarchyService.updateTeamMember(currentUser, memberId, request);
    }
}
