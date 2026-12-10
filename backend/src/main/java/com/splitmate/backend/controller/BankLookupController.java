package com.splitmate.backend.controller;

import com.splitmate.backend.service.BankLookupService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/banks")
public class BankLookupController {

    private final BankLookupService bankLookupService;

    public BankLookupController(BankLookupService bankLookupService) {
        this.bankLookupService = bankLookupService;
    }

    public record BankLookupRequest(
            @NotBlank String bin,
            @NotBlank String accountNumber
    ) {}

    @PostMapping("/lookup")
    public BankLookupService.LookupResult lookup(@Valid @RequestBody BankLookupRequest req) {
        return bankLookupService.lookup(req.bin(), req.accountNumber());
    }
}
