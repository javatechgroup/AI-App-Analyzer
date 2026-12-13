package com.aianalyzer.controller;

import com.aianalyzer.dto.UserDto.CreateManagerRequest;
import com.aianalyzer.dto.UserDto.UpdateManagerRequest;
import com.aianalyzer.dto.UserDto.UserResponse;
import com.aianalyzer.service.UserHierarchyService;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin/managers")
@PreAuthorize("hasRole('ADMIN')")
public class AdminController {

    private final UserHierarchyService userHierarchyService;

    public AdminController(UserHierarchyService userHierarchyService) {
        this.userHierarchyService = userHierarchyService;
    }

    @GetMapping
    public Page<UserResponse> listManagers(
            @PageableDefault(size = 50, sort = "createdAt", direction = Sort.Direction.DESC) Pageable pageable
    ) {
        return userHierarchyService.listManagers(pageable);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public UserResponse createManager(@Valid @RequestBody CreateManagerRequest request) {
        return userHierarchyService.createManager(request);
    }

    @PutMapping("/{managerId}")
    public UserResponse updateManager(
            @PathVariable Long managerId,
            @Valid @RequestBody UpdateManagerRequest request
    ) {
        return userHierarchyService.updateManager(managerId, request);
    }
}
