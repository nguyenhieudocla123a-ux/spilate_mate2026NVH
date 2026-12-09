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
}
