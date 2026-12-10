package com.splitmate.backend.service;

import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;

import static org.junit.jupiter.api.Assertions.*;

class GoogleAuthServiceTest {

    private final GoogleAuthService service = new GoogleAuthService("web-id.apps.googleusercontent.com, android-id.apps.googleusercontent.com");

    @Test
    void acceptsValidTokenInfo() {
        String json = "{\"aud\":\"web-id.apps.googleusercontent.com\",\"email\":\"An@Gmail.com\",\"email_verified\":\"true\",\"name\":\"Nguyen An\",\"picture\":\"https://x/y.jpg\"}";
        GoogleAuthService.GoogleProfile p = service.parseAndValidate(json);
        assertEquals("an@gmail.com", p.email());
        assertEquals("Nguyen An", p.name());
    }

    @Test
    void rejectsWrongAudience() {
        String json = "{\"aud\":\"evil.apps.googleusercontent.com\",\"email\":\"a@b.com\",\"email_verified\":\"true\"}";
        assertThrows(ResponseStatusException.class, () -> service.parseAndValidate(json));
    }

    @Test
    void rejectsUnverifiedEmail() {
        String json = "{\"aud\":\"web-id.apps.googleusercontent.com\",\"email\":\"a@b.com\",\"email_verified\":\"false\"}";
        assertThrows(ResponseStatusException.class, () -> service.parseAndValidate(json));
    }
}
