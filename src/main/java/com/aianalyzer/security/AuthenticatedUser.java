package com.aianalyzer.security;

import com.aianalyzer.domain.Department;
import com.aianalyzer.domain.Role;

public record AuthenticatedUser(
        Long id,
        String name,
        String email,
        Role role,
        Department department
) {
}
