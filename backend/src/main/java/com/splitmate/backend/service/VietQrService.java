package com.splitmate.backend.service;

import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;

/**
 * Generates EMVCo / NAPAS 247 compliant VietQR payload strings locally (zero external cost).
 */
@Service
public class VietQrService {

    private static final String NAPAS_AID = "A000000727";
    private static final String SERVICE_QRIBFTTA = "QRIBFTTA";

    /**
     * Builds a dynamic VietQR payload string with bank BIN, account number, amount (VND), and purpose.
     */
    public String generatePayload(String bankBin, String accountNo, BigDecimal amount, String description) {
        if (bankBin == null || bankBin.isBlank()) {
            throw new IllegalArgumentException("bankBin is required");
        }
        if (accountNo == null || accountNo.isBlank()) {
            throw new IllegalArgumentException("accountNo is required");
        }

        String beneficiaryInfo = tlv("00", bankBin.trim()) + tlv("01", accountNo.trim());
        String merchantAccountInfo = tlv("00", NAPAS_AID)
                + tlv("01", beneficiaryInfo)
                + tlv("02", SERVICE_QRIBFTTA);

        StringBuilder sb = new StringBuilder();
        sb.append(tlv("00", "01")); // Payload Format Indicator
        sb.append(tlv("01", amount != null && amount.compareTo(BigDecimal.ZERO) > 0 ? "12" : "11")); // 12 = Dynamic
        sb.append(tlv("38", merchantAccountInfo));
        sb.append(tlv("53", "704")); // Currency: VND

        if (amount != null && amount.compareTo(BigDecimal.ZERO) > 0) {
            String amountStr = amount.setScale(0, RoundingMode.HALF_UP).toPlainString();
            sb.append(tlv("54", amountStr));
        }

        sb.append(tlv("58", "VN"));

        if (description != null && !description.isBlank()) {
            String sanitized = sanitizeAscii(description).trim();
            if (sanitized.length() > 50) {
                sanitized = sanitized.substring(0, 50);
            }
            if (!sanitized.isEmpty()) {
                sb.append(tlv("62", tlv("08", sanitized)));
            }
        }

        sb.append("6304");
        String crc = crc16CcittFalse(sb.toString());
        sb.append(crc);
        return sb.toString();
    }

    private String tlv(String tag, String value) {
        String len = String.format("%02d", value.length());
        return tag + len + value;
    }

    private String sanitizeAscii(String input) {
        String replaced = input.replace('đ', 'd').replace('Đ', 'D');
        String normalized = Normalizer.normalize(replaced, Normalizer.Form.NFD);
        return normalized.replaceAll("\\p{M}+", "").replaceAll("[^\\x20-\\x7E]", "");
    }

    /**
     * Standard CRC-16/CCITT-FALSE (polynomial 0x1021, init 0xFFFF) required by EMVCo QR.
     */
    private String crc16CcittFalse(String data) {
        int crc = 0xFFFF;
        byte[] bytes = data.getBytes(StandardCharsets.US_ASCII);
        for (byte b : bytes) {
            crc ^= (b & 0xFF) << 8;
            for (int i = 0; i < 8; i++) {
                if ((crc & 0x8000) != 0) {
                    crc = (crc << 1) ^ 0x1021;
                } else {
                    crc <<= 1;
                }
                crc &= 0xFFFF;
            }
        }
        return String.format("%04X", crc);
    }
}
