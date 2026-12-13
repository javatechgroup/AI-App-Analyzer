package com.aianalyzer.service;

import com.aianalyzer.domain.User;
import com.aianalyzer.dto.AuthDto.LoginRequest;
import com.aianalyzer.dto.AuthDto.LoginResponse;
import com.aianalyzer.dto.AuthDto.UserProfile;
import com.aianalyzer.exception.ForbiddenException;
import com.aianalyzer.repository.UserRepository;
import com.aianalyzer.security.AuthenticatedUser;
import com.aianalyzer.security.JwtTokenProvider;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuthService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtTokenProvider jwtTokenProvider;

    public AuthService(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            JwtTokenProvider jwtTokenProvider
    ) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtTokenProvider = jwtTokenProvider;
    }

    @Transactional(readOnly = true)
    public LoginResponse login(LoginRequest request) {
        User user = userRepository.findByEmailIgnoreCase(request.email().trim())
                .orElseThrow(() -> new BadCredentialsException("Invalid credentials"));

        if (!user.isActive()) {
            throw new ForbiddenException("User account is deactivated");
        }
        if (!passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            throw new BadCredentialsException("Invalid credentials");
        }

        String token = jwtTokenProvider.generateToken(user);
        return new LoginResponse(token, toProfile(user));
    }

    public UserProfile toProfile(AuthenticatedUser user) {
        return new UserProfile(user.id(), user.name(), user.email(), user.role(), user.department());
    }

    private UserProfile toProfile(User user) {
        return new UserProfile(user.getId(), user.getName(), user.getEmail(), user.getRole(), user.getDepartment());
    }
}
