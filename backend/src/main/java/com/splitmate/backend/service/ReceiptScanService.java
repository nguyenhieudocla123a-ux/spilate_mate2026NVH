package com.splitmate.backend.service;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * Extracts structured receipt items, totals, and net tax/discount from a
 * receipt photo
 * using the Gemini API (with a clean demo fallback when GEMINI_API_KEY is not
 * configured).
 */
@Service
public class ReceiptScanService {

        public record ScannedItem(String name, BigDecimal price) {
        }

        public record ScannedReceipt(
                        String title,
                        BigDecimal totalAmount,
                        BigDecimal extraAmount,
                        List<ScannedItem> items,
                        boolean demoMode) {
        }

        private final String apiKey;
        private final String model;
        private final RestClient restClient;
        private final ObjectMapper objectMapper;

        public ReceiptScanService(
                        @Value("${app.gemini.api-key:}") String apiKey,
                        @Value("${app.gemini.model:gemini-3.5-flash-lite}") String model) {
                this.apiKey = apiKey;
                this.model = model;
                this.restClient = RestClient.builder()
                                .baseUrl("https://generativelanguage.googleapis.com")
                                .build();
                this.objectMapper = new ObjectMapper();
        }

        public ScannedReceipt scanReceipt(String base64Image, String mimeType) {
                if (apiKey == null || apiKey.isBlank()) {
                        return demoFallback();
                }

                String safeMime = (mimeType == null || mimeType.isBlank()) ? "image/jpeg" : mimeType;
                String prompt = """
                                Đọc ảnh hóa đơn tiếng Việt hoặc tiếng Anh này và trả về đúng 1 JSON object có cấu trúc:
                                {
                                  "title": "Tên quán hoặc tên hóa đơn ngắn gọn",
                                  "totalAmount": 0,
                                  "extraAmount": 0,
                                  "items": [
                                    { "name": "Tên món", "price": 0 }
                                  ]
                                }
                                Quy tắc:
                                - totalAmount là tổng tiền cuối cùng phải thanh toán (số nguyên VND).
                                - extraAmount là (VAT + phí phục vụ - giảm giá), có thể âm hoặc 0.
                                - items là danh sách các món ăn/uống với tổng giá của từng dòng.
                                """;

                Map<String, Object> body = Map.of(
                                "contents", List.of(
                                                Map.of("parts", List.of(
                                                                Map.of("inlineData", Map.of(
                                                                                "mimeType", safeMime,
                                                                                "data", base64Image)),
                                                                Map.of("text", prompt)))),
                                "generationConfig", Map.of(
                                                "responseMimeType", "application/json"));

                try {
                        String responseJson = restClient.post()
                                        .uri("/v1beta/models/{model}:generateContent", model)
                                        .header("x-goog-api-key", apiKey)
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .body(body)
                                        .retrieve()
                                        .body(String.class);

                        return parseGeminiResponse(responseJson, false);
                } catch (RestClientResponseException ex) {
                        throw new ResponseStatusException(
                                        HttpStatus.BAD_GATEWAY,
                                        "Gemini API lỗi " + ex.getStatusCode() + ": " + ex.getResponseBodyAsString()
                        );
                }
        }

        ScannedReceipt parseGeminiResponse(String responseJson, boolean demoMode) {
                try {
                        JsonNode root = objectMapper.readTree(responseJson);
                        String text = root.path("candidates").get(0)
                                        .path("content").path("parts").get(0)
                                        .path("text").asText();
                        JsonNode parsed = objectMapper.readTree(text);

                        String title = parsed.path("title").asText("Hóa đơn quán ăn");
                        BigDecimal total = new BigDecimal(parsed.path("totalAmount").asText("0"));
                        BigDecimal extra = new BigDecimal(parsed.path("extraAmount").asText("0"));
                        List<ScannedItem> items = new ArrayList<>();
                        for (JsonNode itemNode : parsed.path("items")) {
                                items.add(new ScannedItem(
                                                itemNode.path("name").asText("Món"),
                                                new BigDecimal(itemNode.path("price").asText("0"))));
                        }
                        return new ScannedReceipt(title, total, extra, items, demoMode);
                } catch (Exception ex) {
                        throw new IllegalStateException("Failed to parse Gemini receipt response", ex);
                }
        }

        private ScannedReceipt demoFallback() {
                return new ScannedReceipt(
                                "Quán Lẩu Nướng (AI Demo)",
                                new BigDecimal("550000"),
                                new BigDecimal("50000"),
                                List.of(
                                                new ScannedItem("Lẩu Thái Hải Sản", new BigDecimal("300000")),
                                                new ScannedItem("Bò Mỹ nướng", new BigDecimal("150000")),
                                                new ScannedItem("Rau & Nước ngọt", new BigDecimal("50000"))),
                                true);
        }
}
