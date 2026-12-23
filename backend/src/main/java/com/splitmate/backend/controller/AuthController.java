package com.splitmate.backend.controller;

import com.splitmate.backend.entity.User;
import com.splitmate.backend.repository.UserRepository;
import com.splitmate.backend.security.JwtService;
import com.splitmate.backend.service.GoogleAuthService;
import com.splitmate.backend.service.PasswordResetService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.Map;
import java.util.Set;
import java.util.UUID;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final UserRepository userRepo;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final GoogleAuthService googleAuthService;
    private final PasswordResetService passwordResetService;

    public AuthController(UserRepository userRepo, PasswordEncoder passwordEncoder, JwtService jwtService,
                          GoogleAuthService googleAuthService, PasswordResetService passwordResetService) {
        this.userRepo = userRepo;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.googleAuthService = googleAuthService;
        this.passwordResetService = passwordResetService;
    }

    private static final Set<String> COMMON_WEAK_PASSWORDS = Set.of(
            "12345678", "123456789", "1234567890", "password", "password1", "password123",
            "qwerty123", "abc12345", "iloveyou1", "admin123", "splitmate123"
    );

    private static void validateNotCommonWeakPassword(String rawPassword) {
        if (rawPassword == null || COMMON_WEAK_PASSWORDS.contains(rawPassword.trim().toLowerCase())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Mật khẩu quá dễ đoán, vui lòng chọn mật khẩu khác");
        }
    }

    public record GoogleLoginRequest(@NotBlank String idToken) {}

    public record RegisterRequest(
            @NotBlank String name,
            @Email @NotBlank String email,
            @NotBlank(message = "Mật khẩu không được để trống")
            @Size(min = 8, max = 72, message = "Mật khẩu phải từ 8 đến 72 ký tự")
            @Pattern(regexp = "^(?=.*[A-Za-z])(?=.*\\d).+$", message = "Mật khẩu cần có ít nhất 1 chữ cái và 1 chữ số")
            String password
    ) {}

    public record LoginRequest(
            @Email @NotBlank String email,
            @NotBlank String password
    ) {}

    public record AuthResponse(String accessToken, User user) {}

    public record ForgotPasswordRequest(@Email @NotBlank String email) {}

    public record VerifyOtpRequest(@Email @NotBlank String email, @NotBlank String otp) {}

    public record ResetPasswordRequest(
            @Email @NotBlank String email,
            @NotBlank String otp,
            @NotBlank(message = "Mật khẩu mới không được để trống")
            @Size(min = 8, max = 72, message = "Mật khẩu mới phải từ 8 đến 72 ký tự")
            @Pattern(regexp = "^(?=.*[A-Za-z])(?=.*\\d).+$", message = "Mật khẩu mới cần có ít nhất 1 chữ cái và 1 chữ số")
            String newPassword
    ) {}

    @PostMapping("/register")
    @ResponseStatus(HttpStatus.CREATED)
    public AuthResponse register(@Valid @RequestBody RegisterRequest req) {
        validateNotCommonWeakPassword(req.password());
        if (userRepo.findByEmail(req.email()).isPresent()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Email already registered");
        }
        User user = new User();
        user.setName(req.name());
        user.setEmail(req.email().toLowerCase());
        user.setPasswordHash(passwordEncoder.encode(req.password()));
        User saved = userRepo.save(user);
        String token = jwtService.generateToken(saved.getId(), saved.getEmail());
        return new AuthResponse(token, saved);
    }

    @PostMapping("/login")
    public AuthResponse login(@Valid @RequestBody LoginRequest req) {
        User user = userRepo.findByEmail(req.email().toLowerCase())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid credentials"));
        if (user.getPasswordHash() == null || !passwordEncoder.matches(req.password(), user.getPasswordHash())) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid credentials");
        }
        String token = jwtService.generateToken(user.getId(), user.getEmail());
        return new AuthResponse(token, user);
    }

    @PostMapping("/google")
    public AuthResponse google(@Valid @RequestBody GoogleLoginRequest req) {
        GoogleAuthService.GoogleProfile profile = googleAuthService.verify(req.idToken());
        User user = userRepo.findByEmail(profile.email()).orElseGet(() -> {
            User u = new User();
            u.setName(profile.name());
            u.setEmail(profile.email());
            u.setAvatarUrl(profile.picture());
            return userRepo.save(u);
        });
        if ((user.getAvatarUrl() == null || user.getAvatarUrl().isBlank()) && profile.picture() != null) {
            user.setAvatarUrl(profile.picture());
            user = userRepo.save(user);
        }
        String token = jwtService.generateToken(user.getId(), user.getEmail());
        return new AuthResponse(token, user);
    }

    @GetMapping("/me")
    public User me(Authentication authentication) {
        if (authentication == null || !(authentication.getPrincipal() instanceof UUID userId)) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Unauthorized");
        }
        return userRepo.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));
    }

    @PostMapping("/forgot-password")
    public PasswordResetService.SendOtpResult forgotPassword(@Valid @RequestBody ForgotPasswordRequest req) {
        return passwordResetService.sendOtp(req.email());
    }

    @PostMapping("/verify-otp")
    public PasswordResetService.VerifyOtpResult verifyOtp(@Valid @RequestBody VerifyOtpRequest req) {
        return passwordResetService.verifyOtp(req.email(), req.otp());
    }

    @PostMapping("/reset-password")
    public Map<String, Object> resetPassword(@Valid @RequestBody ResetPasswordRequest req) {
        validateNotCommonWeakPassword(req.newPassword());
        passwordResetService.resetPassword(req.email(), req.otp(), req.newPassword());
        return Map.of("success", true, "message", "Đổi mật khẩu thành công!");
    }
}
