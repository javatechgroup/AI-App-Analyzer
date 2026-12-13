package com.aianalyzer.security;

import com.aianalyzer.config.AppProperties;
import com.aianalyzer.domain.Department;
import com.aianalyzer.domain.Role;
import com.aianalyzer.domain.User;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import java.nio.charset.StandardCharsets;
import java.util.Date;
import javax.crypto.SecretKey;
import org.springframework.stereotype.Component;

@Component
public class JwtTokenProvider {

    private final SecretKey signingKey;
    private final long expirationMs;

    public JwtTokenProvider(AppProperties properties) {
        this.signingKey = Keys.hmacShaKeyFor(properties.security().jwtSecret().getBytes(StandardCharsets.UTF_8));
        this.expirationMs = properties.security().jwtExpirationMs();
    }

    public String generateToken(User user) {
        Date now = new Date();
        Date expiry = new Date(now.getTime() + expirationMs);
        return Jwts.builder()
                .subject(user.getEmail())
                .claim("uid", user.getId())
                .claim("name", user.getName())
                .claim("role", user.getRole().name())
                .claim("dept", user.getDepartment().name())
                .issuedAt(now)
                .expiration(expiry)
                .signWith(signingKey)
                .compact();
    }

    public AuthenticatedUser parseToken(String token) {
        Claims claims = Jwts.parser()
                .verifyWith(signingKey)
                .build()
                .parseSignedClaims(token)
                .getPayload();

        Long id = claims.get("uid", Long.class);
        String name = claims.get("name", String.class);
        String email = claims.getSubject();
        Role role = Role.valueOf(claims.get("role", String.class));
        Department department = Department.valueOf(claims.get("dept", String.class));
        return new AuthenticatedUser(id, name, email, role, department);
    }
}
