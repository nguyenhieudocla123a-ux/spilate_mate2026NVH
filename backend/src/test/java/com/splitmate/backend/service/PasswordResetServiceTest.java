package com.splitmate.backend.service;

import com.splitmate.backend.entity.PasswordResetOtp;
import com.splitmate.backend.entity.User;
import com.splitmate.backend.repository.PasswordResetOtpRepository;
import com.splitmate.backend.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.server.ResponseStatusException;

import java.lang.reflect.Proxy;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.*;

class PasswordResetServiceTest {

    private Map<String, User> usersByEmail;
    private AtomicReference<PasswordResetOtp> activeOtp;
    private PasswordEncoder passwordEncoder;
    private PasswordResetService service;

    @BeforeEach
    void setUp() {
        usersByEmail = new HashMap<>();
        activeOtp = new AtomicReference<>();
        passwordEncoder = new BCryptPasswordEncoder();

        UserRepository userRepo = (UserRepository) Proxy.newProxyInstance(
                UserRepository.class.getClassLoader(),
                new Class<?>[]{UserRepository.class},
                (proxy, method, args) -> switch (method.getName()) {
                    case "findByEmail" -> Optional.ofNullable(usersByEmail.get((String) args[0]));
                    case "save" -> {
                        User u = (User) args[0];
                        usersByEmail.put(u.getEmail(), u);
                        yield u;
                    }
                    default -> throw new UnsupportedOperationException(method.getName());
                }
        );

        PasswordResetOtpRepository otpRepo = (PasswordResetOtpRepository) Proxy.newProxyInstance(
                PasswordResetOtpRepository.class.getClassLoader(),
                new Class<?>[]{PasswordResetOtpRepository.class},
                (proxy, method, args) -> switch (method.getName()) {
                    case "findTopByEmailAndUsedFalseOrderByCreatedAtDesc" -> {
                        PasswordResetOtp cur = activeOtp.get();
                        if (cur != null && !cur.isUsed() && cur.getEmail().equals(args[0])) {
                            yield Optional.of(cur);
                        }
                        yield Optional.empty();
                    }
                    case "save" -> {
                        PasswordResetOtp o = (PasswordResetOtp) args[0];
                        activeOtp.set(o);
                        yield o;
                    }
                    default -> throw new UnsupportedOperationException(method.getName());
                }
        );

        service = new PasswordResetService(
                userRepo, otpRepo, passwordEncoder,
                "smtp.gmail.com", 587, "", "", ""
        );
    }

    @Test
    void sendOtpRejectsUnknownEmail() {
        ResponseStatusException ex = assertThrows(
                ResponseStatusException.class,
                () -> service.sendOtp("unknown@splitmate.vn")
        );
        assertEquals(HttpStatus.NOT_FOUND, ex.getStatusCode());
    }

    @Test
    void sendVerifyAndResetPasswordSucceedsInDevMode() {
        User user = new User();
        user.setName("Hiếu");
        user.setEmail("hieu@splitmate.vn");
        user.setPasswordHash(passwordEncoder.encode("oldpass123"));
        usersByEmail.put(user.getEmail(), user);

        PasswordResetService.SendOtpResult sent = service.sendOtp("HIEU@splitmate.vn");
        assertTrue(sent.devMode());
        assertNotNull(sent.devOtp());
        assertEquals(6, sent.devOtp().length());

        // Wrong OTP fails and increments attempt
        assertThrows(ResponseStatusException.class, () -> service.verifyOtp("hieu@splitmate.vn", "999999"));
        assertEquals(1, activeOtp.get().getAttempts());

        // Valid OTP verifies cleanly
        PasswordResetService.VerifyOtpResult verified = service.verifyOtp("hieu@splitmate.vn", sent.devOtp());
        assertTrue(verified.valid());

        // Reset password updates user passwordHash & consumes OTP
        service.resetPassword("hieu@splitmate.vn", sent.devOtp(), "newpass456");
        assertTrue(passwordEncoder.matches("newpass456", user.getPasswordHash()));
        assertTrue(activeOtp.get().isUsed());

        // Reusing same OTP after reset fails
        assertThrows(ResponseStatusException.class, () -> service.verifyOtp("hieu@splitmate.vn", sent.devOtp()));
    }

    @Test
    void expiredOtpThrowsBadRequestAndMarksUsed() {
        PasswordResetOtp expired = new PasswordResetOtp();
        expired.setEmail("hieu@splitmate.vn");
        expired.setOtpHash(passwordEncoder.encode("123456"));
        expired.setCreatedAt(Instant.now().minusSeconds(400));
        expired.setExpiresAt(Instant.now().minusSeconds(100));
        activeOtp.set(expired);

        ResponseStatusException ex = assertThrows(
                ResponseStatusException.class,
                () -> service.verifyOtp("hieu@splitmate.vn", "123456")
        );
        assertEquals(HttpStatus.BAD_REQUEST, ex.getStatusCode());
        assertTrue(expired.isUsed());
    }
}
