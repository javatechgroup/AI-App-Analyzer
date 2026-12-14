package com.aianalyzer.service;

import com.aianalyzer.domain.Role;
import com.aianalyzer.domain.User;
import com.aianalyzer.dto.UserDto.CreateUserRequest;
import com.aianalyzer.dto.UserDto.UpdateUserRequest;
import com.aianalyzer.dto.UserDto.UserResponse;
import com.aianalyzer.exception.BadRequestException;
import com.aianalyzer.exception.ConflictException;
import com.aianalyzer.exception.NotFoundException;
import com.aianalyzer.repository.UserRepository;
import com.aianalyzer.security.AuthenticatedUser;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Manages simple two-role (ADMIN and USER) accounts without manager/department hierarchy.
 */
@Service
public class UserManagementService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    public UserManagementService(UserRepository userRepository, PasswordEncoder passwordEncoder) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @Transactional(readOnly = true)
    public Page<UserResponse> listUsers(Pageable pageable) {
        return userRepository.findAll(pageable).map(this::toResponse);
    }

    @Transactional
    public UserResponse createUser(CreateUserRequest request) {
        String email = request.email().trim().toLowerCase();
        if (userRepository.existsByEmailIgnoreCase(email)) {
            throw new ConflictException("A user with email " + email + " already exists");
        }
        Role role = request.role() != null ? request.role() : Role.USER;
        User user = new User(
                request.name().trim(),
                email,
                passwordEncoder.encode(request.password()),
                role
        );
        return toResponse(userRepository.save(user));
    }

    @Transactional
    public UserResponse updateUser(AuthenticatedUser currentAdmin, Long userId, UpdateUserRequest request) {
        User target = userRepository.findById(userId)
                .orElseThrow(() -> new NotFoundException("User not found: " + userId));
        if (currentAdmin != null && currentAdmin.id().equals(userId) && Boolean.FALSE.equals(request.active())) {
            throw new BadRequestException("You cannot deactivate your own admin account");
        }
        target.setName(request.name().trim());
        if (request.role() != null) {
            target.setRole(request.role());
        }
        if (request.active() != null) {
            target.setActive(request.active());
        }
        return toResponse(userRepository.save(target));
    }

    private UserResponse toResponse(User user) {
        return new UserResponse(
                user.getId(),
                user.getName(),
                user.getEmail(),
                user.getRole(),
                user.isActive(),
                user.getCreatedAt()
        );
    }
}
