package com.aianalyzer.dto;

import com.aianalyzer.domain.Role;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.Instant;

public final class UserDto {

    private UserDto() {
    }

    public record CreateUserRequest(
            @NotBlank @Size(max = 120) String name,
            @NotBlank @Email @Size(max = 180) String email,
            @NotBlank @Size(min = 6, max = 100) String password,
            Role role
    ) {
    }

    public record UpdateUserRequest(
            @NotBlank @Size(max = 120) String name,
            Role role,
            Boolean active
    ) {
    }

    public record UserResponse(
            Long id,
            String name,
            String email,
            Role role,
            boolean active,
            Instant createdAt
    ) {
    }
}
