package com.aianalyzer.controller;

import com.aianalyzer.dto.PageResponse;
import com.aianalyzer.dto.UserDto.CreateUserRequest;
import com.aianalyzer.dto.UserDto.UpdateUserRequest;
import com.aianalyzer.dto.UserDto.UserResponse;
import com.aianalyzer.security.AuthenticatedUser;
import com.aianalyzer.service.UserManagementService;
import jakarta.validation.Valid;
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
@RequestMapping("/api/admin/users")
@PreAuthorize("hasRole('ADMIN')")
public class AdminController {

    private final UserManagementService userManagementService;

    public AdminController(UserManagementService userManagementService) {
        this.userManagementService = userManagementService;
    }

    @GetMapping
    public PageResponse<UserResponse> listUsers(
            @PageableDefault(size = 50, sort = "createdAt", direction = Sort.Direction.DESC) Pageable pageable
    ) {
        return PageResponse.from(userManagementService.listUsers(pageable));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public UserResponse createUser(@Valid @RequestBody CreateUserRequest request) {
        return userManagementService.createUser(request);
    }

    @PutMapping("/{userId}")
    public UserResponse updateUser(
            @AuthenticationPrincipal AuthenticatedUser currentAdmin,
            @PathVariable Long userId,
            @Valid @RequestBody UpdateUserRequest request
    ) {
        return userManagementService.updateUser(currentAdmin, userId, request);
    }
}
