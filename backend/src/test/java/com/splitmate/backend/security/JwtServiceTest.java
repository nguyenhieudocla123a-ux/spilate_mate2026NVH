package com.splitmate.backend.security;

import org.junit.jupiter.api.Test;

import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

class JwtServiceTest {

    private final JwtService jwtService = new JwtService(
            "splitmate-test-secret-key-must-be-at-least-32-bytes-long",
            3600_000L
    );

    @Test
    void generatesAndValidatesJwtToken() {
        UUID userId = UUID.randomUUID();
        String token = jwtService.generateToken(userId, "an@splitmate.vn");

        assertTrue(jwtService.isValid(token));
        assertEquals(userId, jwtService.extractUserId(token));
        assertFalse(jwtService.isValid(token + "tampered"));
    }
}
