package com.splitmate.backend.controller;

import com.splitmate.backend.service.ReceiptScanService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/ai")
public class AiReceiptController {

    private final ReceiptScanService receiptScanService;

    public AiReceiptController(ReceiptScanService receiptScanService) {
        this.receiptScanService = receiptScanService;
    }

    public record ScanReceiptRequest(@NotBlank String base64Image, String mimeType) {}

    @PostMapping("/scan-receipt")
    public ReceiptScanService.ScannedReceipt scanReceipt(@Valid @RequestBody ScanReceiptRequest req) {
        return receiptScanService.scanReceipt(req.base64Image(), req.mimeType());
    }
}
