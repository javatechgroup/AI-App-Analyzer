package com.aianalyzer.repository;

import com.aianalyzer.domain.Department;
import com.aianalyzer.domain.Role;
import com.aianalyzer.domain.User;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface UserRepository extends JpaRepository<User, Long> {
    Optional<User> findByEmailIgnoreCase(String email);

    boolean existsByEmailIgnoreCase(String email);

    Page<User> findByRole(Role role, Pageable pageable);

    Page<User> findByDepartmentAndRoleNot(Department department, Role excludedRole, Pageable pageable);

    Page<User> findByActiveTrue(Pageable pageable);
}
