package com.splitmate.backend.service;

import org.junit.jupiter.api.Test;

import java.math.BigDecimal;

import static org.junit.jupiter.api.Assertions.*;

class ReceiptScanServiceTest {

    @Test
    void returnsDemoFallbackWhenApiKeyIsBlank() {
        ReceiptScanService service = new ReceiptScanService("", "gemini-2.5-flash");
        ReceiptScanService.ScannedReceipt result = service.scanReceipt("ZmFrZQ==", "image/jpeg");

        assertTrue(result.demoMode());
        assertEquals(new BigDecimal("550000"), result.totalAmount());
        assertEquals(3, result.items().size());
    }

    @Test
    void parsesGeminiJsonCandidateCleanly() {
        ReceiptScanService service = new ReceiptScanService("key", "gemini-2.5-flash");
        String fakeGeminiJson = """
                {
                  "candidates": [{
                    "content": {
                      "parts": [{
                        "text": "{\\"title\\":\\"Phở Thìn\\",\\"totalAmount\\":180000,\\"extraAmount\\":0,\\"items\\":[{\\"name\\":\\"Phở tái lăn\\",\\"price\\":90000},{\\"name\\":\\"Phở gầu\\",\\"price\\":90000}]}"
                      }]
                    }
                  }]
                }
                """;

        ReceiptScanService.ScannedReceipt result = service.parseGeminiResponse(fakeGeminiJson, false);

        assertFalse(result.demoMode());
        assertEquals("Phở Thìn", result.title());
        assertEquals(new BigDecimal("180000"), result.totalAmount());
        assertEquals(2, result.items().size());
    }
}
