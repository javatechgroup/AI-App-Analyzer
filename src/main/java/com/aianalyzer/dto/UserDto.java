package com.aianalyzer.dto;

import com.aianalyzer.domain.Department;
import com.aianalyzer.domain.Role;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;

public final class UserDto {

    private UserDto() {
    }

    public record CreateManagerRequest(
            @NotBlank @Size(max = 120) String name,
            @NotBlank @Email @Size(max = 180) String email,
            @NotBlank @Size(min = 6, max = 100) String password,
            @NotNull Department department
    ) {
    }

    public record UpdateManagerRequest(
            @NotBlank @Size(max = 120) String name,
            @NotNull Department department,
            Boolean active
    ) {
    }

    public record CreateTeamMemberRequest(
            @NotBlank @Size(max = 120) String name,
            @NotBlank @Email @Size(max = 180) String email,
            @NotBlank @Size(min = 6, max = 100) String password
    ) {
    }

    public record UpdateTeamMemberRequest(
            @NotBlank @Size(max = 120) String name,
            Boolean active
    ) {
    }

    public record UserResponse(
            Long id,
            String name,
            String email,
            Role role,
            Department department,
            Long managerId,
            boolean active,
            Instant createdAt
    ) {
    }
}
