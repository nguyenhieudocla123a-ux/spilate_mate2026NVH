package com.splitmate.backend.service;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class BankLookupServiceTest {

    @Test
    void returnsDemoModeWhenKeysMissing() {
        BankLookupService service = new BankLookupService("", "");
        BankLookupService.LookupResult res = service.lookup("970422", "0901234567");
        assertFalse(res.valid());
        assertTrue(res.demoMode());
        assertNull(res.accountName());
    }

    @Test
    void parsesValidVietQrResponse() {
        BankLookupService service = new BankLookupService("cid", "key");
        String json = """
                {
                  "code": "00",
                  "desc": "success",
                  "data": {
                    "accountName": "NGUYEN VAN AN"
                  }
                }
                """;
        BankLookupService.LookupResult res = service.parseLookupResponse("0901234567", json);
        assertTrue(res.valid());
        assertFalse(res.demoMode());
        assertEquals("NGUYEN VAN AN", res.accountName());
    }

    @Test
    void parsesInvalidAccountCode42() {
        BankLookupService service = new BankLookupService("cid", "key");
        String json = """
                {
                  "code": "42",
                  "desc": "Account number does not exist",
                  "data": null
                }
                """;
        BankLookupService.LookupResult res = service.parseLookupResponse("0000000000", json);
        assertFalse(res.valid());
        assertNull(res.accountName());
        assertTrue(res.message().contains("không tồn tại"));
    }

    @Test
    void parsesFreeQuotaExceededCode44() {
        BankLookupService service = new BankLookupService("cid", "key");
        String json = """
                {
                  "code": "44",
                  "desc": "Free API Key. Limit exceed. Please contact us(https://casso.vn) to get production Api Key.",
                  "data": null
                }
                """;
        BankLookupService.LookupResult res = service.parseLookupResponse("0325864908", json);
        assertFalse(res.valid());
        assertNull(res.accountName());
        assertTrue(res.message().contains("Hết lượt tra cứu miễn phí"));
    }
}
