package com.splitmate.backend.service;

import org.junit.jupiter.api.Test;

import java.math.BigDecimal;

import static org.junit.jupiter.api.Assertions.*;

class VietQrServiceTest {

    private final VietQrService service = new VietQrService();

    @Test
    void generatesValidEmvCoVietQrPayloadWithCrc() {
        String payload = service.generatePayload("970436", "1012345678", new BigDecimal("150000"), "SplitMate Da Lat");

        assertTrue(payload.startsWith("000201010212"));
        assertTrue(payload.contains("A000000727"));
        assertTrue(payload.contains("970436"));
        assertTrue(payload.contains("1012345678"));
        assertTrue(payload.contains("5303704"));
        assertTrue(payload.contains("5406150000"));
        assertTrue(payload.contains("5802VN"));
        assertTrue(payload.matches(".*6304[0-9A-F]{4}$"));
    }

    @Test
    void throwsWhenBankBinOrAccountIsMissing() {
        assertThrows(IllegalArgumentException.class,
                () -> service.generatePayload("", "1012345678", new BigDecimal("10000"), "test"));
        assertThrows(IllegalArgumentException.class,
                () -> service.generatePayload("970436", " ", new BigDecimal("10000"), "test"));
    }
}
