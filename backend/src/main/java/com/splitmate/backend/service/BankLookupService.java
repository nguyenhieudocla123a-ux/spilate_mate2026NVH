package com.splitmate.backend.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Verifies a Vietnamese bank account against NAPAS/VietQR Lookup API
 * and returns the official account holder name when valid.
 */
@Service
public class BankLookupService {

    public record LookupResult(
            boolean valid,
            String accountNumber,
            String accountName,
            String message,
            boolean demoMode
    ) {}

    private final String clientId;
    private final String apiKey;
    private final RestClient restClient;
    private final ObjectMapper objectMapper;
    private final Map<String, LookupResult> verifiedCache = new ConcurrentHashMap<>();

    public BankLookupService(
            @Value("${app.vietqr.client-id:}") String clientId,
            @Value("${app.vietqr.api-key:}") String apiKey) {
        this.clientId = clientId != null ? clientId.trim() : "";
        this.apiKey = apiKey != null ? apiKey.trim() : "";
        this.restClient = RestClient.builder()
                .baseUrl("https://api.vietqr.io")
                .build();
        this.objectMapper = new ObjectMapper();
    }

    public LookupResult lookup(String bin, String accountNumber) {
        String cleanBin = bin != null ? bin.trim() : "";
        String cleanAcc = accountNumber != null ? accountNumber.replaceAll("\\s+", "") : "";

        if (cleanBin.isBlank() || cleanAcc.isBlank()) {
            return new LookupResult(false, cleanAcc, null, "Vui lòng nhập đầy đủ ngân hàng và số tài khoản.", false);
        }

        if (clientId.isBlank() || apiKey.isBlank()) {
            return new LookupResult(
                    false,
                    cleanAcc,
                    null,
                    "Backend chưa cấu hình VIETQR_CLIENT_ID / VIETQR_API_KEY trong file .env.",
                    true
            );
        }

        String cacheKey = cleanBin + ":" + cleanAcc;
        LookupResult cached = verifiedCache.get(cacheKey);
        if (cached != null) {
            return cached;
        }

        try {
            String responseJson = restClient.post()
                    .uri("/v2/lookup")
                    .header("x-client-id", clientId)
                    .header("x-api-key", apiKey)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of("bin", cleanBin, "accountNumber", cleanAcc))
                    .retrieve()
                    .body(String.class);

            LookupResult parsed = parseLookupResponse(cleanAcc, responseJson);
            if (parsed.valid()) {
                verifiedCache.put(cacheKey, parsed);
            }
            return parsed;
        } catch (RestClientResponseException ex) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_GATEWAY,
                    "VietQR API lỗi " + ex.getStatusCode() + ": " + ex.getResponseBodyAsString()
            );
        } catch (Exception ex) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_GATEWAY,
                    "Không kết nối được VietQR Lookup: " + ex.getMessage()
            );
        }
    }

    LookupResult parseLookupResponse(String accountNumber, String responseJson) {
        if (responseJson == null || responseJson.isBlank()) {
            return new LookupResult(false, accountNumber, null, "VietQR trả về phản hồi rỗng.", false);
        }

        try {
            JsonNode root = objectMapper.readTree(responseJson);
            String code = root.path("code").asText("");
            String desc = root.path("desc").asText("");

            if ("00".equals(code)) {
                JsonNode data = root.path("data");
                String accName = data.path("accountName").asText("").trim();
                if (accName.isBlank()) {
                    return new LookupResult(false, accountNumber, null, "Không đọc được tên chủ tài khoản.", false);
                }
                return new LookupResult(true, accountNumber, accName, "Đã xác thực chủ tài khoản qua NAPAS / VietQR.", false);
            }

            String friendly = mapErrorMessage(code, desc);
            return new LookupResult(false, accountNumber, null, friendly, false);
        } catch (Exception ex) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Lỗi đọc JSON từ VietQR: " + ex.getMessage());
        }
    }

    private String mapErrorMessage(String code, String desc) {
        return switch (code) {
            case "42" -> "Số tài khoản không tồn tại hoặc không thuộc ngân hàng đã chọn.";
            case "21" -> "Mã ngân hàng (BIN) không hợp lệ.";
            case "40" -> "Sai VIETQR_CLIENT_ID hoặc VIETQR_API_KEY.";
            case "41", "44" -> "Hết lượt tra cứu miễn phí VietQR — bạn hãy tự nhập tên chủ thẻ bên dưới.";
            default -> (desc != null && !desc.isBlank())
                    ? "VietQR báo lỗi (" + code + "): " + desc
                    : "Không thể xác thực số tài khoản (" + code + ").";
        };
    }
}
