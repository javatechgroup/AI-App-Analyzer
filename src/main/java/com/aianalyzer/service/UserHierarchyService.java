package com.aianalyzer.service;

import com.aianalyzer.domain.Department;
import com.aianalyzer.domain.Role;
import com.aianalyzer.domain.User;
import com.aianalyzer.dto.UserDto.CreateManagerRequest;
import com.aianalyzer.dto.UserDto.CreateTeamMemberRequest;
import com.aianalyzer.dto.UserDto.UpdateManagerRequest;
import com.aianalyzer.dto.UserDto.UpdateTeamMemberRequest;
import com.aianalyzer.dto.UserDto.UserResponse;
import com.aianalyzer.exception.BadRequestException;
import com.aianalyzer.exception.ConflictException;
import com.aianalyzer.exception.ForbiddenException;
import com.aianalyzer.exception.NotFoundException;
import com.aianalyzer.repository.UserRepository;
import com.aianalyzer.security.AuthenticatedUser;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class UserHierarchyService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    public UserHierarchyService(UserRepository userRepository, PasswordEncoder passwordEncoder) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @Transactional(readOnly = true)
    public Page<UserResponse> listManagers(Pageable pageable) {
        return userRepository.findByRole(Role.MANAGER, pageable)
                .map(this::toResponse);
    }

    @Transactional
    public UserResponse createManager(CreateManagerRequest request) {
        validateManagerDepartment(request.department());
        String email = request.email().trim().toLowerCase();
        if (userRepository.existsByEmailIgnoreCase(email)) {
            throw new ConflictException("A user with email " + email + " already exists");
        }
        User manager = new User(
                request.name().trim(),
                email,
                passwordEncoder.encode(request.password()),
                Role.MANAGER,
                request.department(),
                null
        );
        return toResponse(userRepository.save(manager));
    }

    @Transactional
    public UserResponse updateManager(Long managerId, UpdateManagerRequest request) {
        validateManagerDepartment(request.department());
        User manager = userRepository.findById(managerId)
                .orElseThrow(() -> new NotFoundException("Manager not found: " + managerId));
        if (manager.getRole() != Role.MANAGER) {
            throw new BadRequestException("Target user is not a manager");
        }
        manager.setName(request.name().trim());
        manager.setDepartment(request.department());
        if (request.active() != null) {
            manager.setActive(request.active());
        }
        return toResponse(userRepository.save(manager));
    }

    @Transactional(readOnly = true)
    public Page<UserResponse> listTeamMembers(AuthenticatedUser manager, Pageable pageable) {
        return userRepository
                .findByDepartmentAndRoleNot(manager.department(), Role.MANAGER, pageable)
                .map(this::toResponse);
    }

    @Transactional
    public UserResponse createTeamMember(AuthenticatedUser manager, CreateTeamMemberRequest request) {
        validateManagerDepartment(manager.department());
        String email = request.email().trim().toLowerCase();
        if (userRepository.existsByEmailIgnoreCase(email)) {
            throw new ConflictException("A user with email " + email + " already exists");
        }
        User member = new User(
                request.name().trim(),
                email,
                passwordEncoder.encode(request.password()),
                manager.department().defaultTeamRole(),
                manager.department(),
                manager.id()
        );
        return toResponse(userRepository.save(member));
    }

    @Transactional
    public UserResponse updateTeamMember(AuthenticatedUser manager, Long memberId, UpdateTeamMemberRequest request) {
        User member = userRepository.findById(memberId)
                .orElseThrow(() -> new NotFoundException("Team member not found: " + memberId));
        if (member.getDepartment() != manager.department() || member.getRole() == Role.MANAGER || member.getRole() == Role.ADMIN) {
            throw new ForbiddenException("You can only modify team members inside your own department");
        }
        member.setName(request.name().trim());
        if (request.active() != null) {
            member.setActive(request.active());
        }
        return toResponse(userRepository.save(member));
    }

    @Transactional(readOnly = true)
    public Page<UserResponse> listActiveUsers(Pageable pageable) {
        return userRepository.findByActiveTrue(pageable)
                .map(this::toResponse);
    }

    private void validateManagerDepartment(Department department) {
        if (department == Department.ALL) {
            throw new BadRequestException("Manager department must be QA, UI, DEV, or SECURITY");
        }
    }

    private UserResponse toResponse(User user) {
        return new UserResponse(
                user.getId(),
                user.getName(),
                user.getEmail(),
                user.getRole(),
                user.getDepartment(),
                user.getManagerId(),
                user.isActive(),
                user.getCreatedAt()
        );
    }
}
