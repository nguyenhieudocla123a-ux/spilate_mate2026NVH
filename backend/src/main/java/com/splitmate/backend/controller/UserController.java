package com.splitmate.backend.controller;

import com.splitmate.backend.entity.User;
import com.splitmate.backend.repository.UserRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/users")
public class UserController {

    private final UserRepository userRepository;

    public UserController(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    public record CreateUserRequest(@NotBlank String name, @Email @NotBlank String email) {}

    public record UpdateBankRequest(
            @NotBlank String bankBin,
            @NotBlank String bankShortName,
            @NotBlank String bankAccountNo,
            String bankAccountName
    ) {}

    public record UpdateProfileRequest(
            @NotBlank String name,
            String phoneNumber,
            String bio,
            String avatarUrl
    ) {}

    @GetMapping
    public List<User> listUsers() {
        return userRepository.findAll();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public User createUser(@Valid @RequestBody CreateUserRequest req) {
        return userRepository.findByEmail(req.email()).orElseGet(() -> {
            User u = new User();
            u.setName(req.name());
            u.setEmail(req.email());
            return userRepository.save(u);
        });
    }

    @PutMapping("/{userId}/bank")
    public User updateBank(@PathVariable UUID userId, @Valid @RequestBody UpdateBankRequest req) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));
        user.setBankBin(req.bankBin());
        user.setBankShortName(req.bankShortName());
        user.setBankAccountNo(req.bankAccountNo());
        user.setBankAccountName(req.bankAccountName());
        return userRepository.save(user);
    }

    @PutMapping("/{userId}/profile")
    public User updateProfile(@PathVariable UUID userId, @Valid @RequestBody UpdateProfileRequest req) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));
        user.setName(req.name().trim());
        user.setPhoneNumber(req.phoneNumber() != null ? req.phoneNumber().trim() : null);
        user.setBio(req.bio() != null ? req.bio().trim() : null);
        user.setAvatarUrl(req.avatarUrl() != null && !req.avatarUrl().isBlank() ? req.avatarUrl() : null);
        return userRepository.save(user);
    }
}
