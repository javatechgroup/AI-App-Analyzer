package com.aianalyzer.dto;

import com.aianalyzer.domain.Department;
import com.aianalyzer.domain.Role;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;

public final class AuthDto {

    private AuthDto() {
    }

    public record LoginRequest(
            @NotBlank @Email String email,
            @NotBlank String password
    ) {
    }

    public record UserProfile(
            Long id,
            String name,
            String email,
            Role role,
            Department department
    ) {
    }

    public record LoginResponse(
            String token,
            UserProfile user
    ) {
    }
}
