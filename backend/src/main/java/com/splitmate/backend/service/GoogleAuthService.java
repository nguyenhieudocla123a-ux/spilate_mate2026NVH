package com.splitmate.backend.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.util.Arrays;
import java.util.List;

/**
 * Verifies a Google Sign-In ID token through Google's tokeninfo endpoint and
 * checks that it was issued for one of our OAuth client IDs.
 */
@Service
public class GoogleAuthService {

    public record GoogleProfile(String email, String name, String picture) {}

    private final List<String> allowedClientIds;
    private final RestClient restClient;
    private final ObjectMapper objectMapper = new ObjectMapper();

    public GoogleAuthService(@Value("${app.google.client-ids:}") String clientIds) {
        this.allowedClientIds = Arrays.stream(clientIds.split(","))
                .map(String::trim)
                .filter(s -> !s.isBlank())
                .toList();
        this.restClient = RestClient.builder().baseUrl("https://oauth2.googleapis.com").build();
    }

    public GoogleProfile verify(String idToken) {
        if (allowedClientIds.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Backend chưa cấu hình GOOGLE_CLIENT_IDS trong file .env");
        }
        String body;
        try {
            body = restClient.get()
                    .uri(uri -> uri.path("/tokeninfo").queryParam("id_token", idToken).build())
                    .retrieve()
                    .body(String.class);
        } catch (RestClientResponseException ex) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Google token không hợp lệ hoặc đã hết hạn");
        } catch (Exception ex) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Không kết nối được Google: " + ex.getMessage());
        }
        return parseAndValidate(body);
    }

    GoogleProfile parseAndValidate(String body) {
        try {
            JsonNode node = objectMapper.readTree(body);
            String aud = node.path("aud").asText("");
            if (!allowedClientIds.contains(aud)) {
                throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Token không thuộc ứng dụng SplitMate");
            }
            String email = node.path("email").asText("").toLowerCase();
            boolean verified = "true".equalsIgnoreCase(node.path("email_verified").asText("false"));
            if (email.isBlank() || !verified) {
                throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Email Google chưa được xác minh");
            }
            String name = node.path("name").asText("");
            if (name.isBlank()) {
                name = email.substring(0, email.indexOf('@'));
            }
            String picture = node.path("picture").asText("");
            return new GoogleProfile(email, name, picture.isBlank() ? null : picture);
        } catch (ResponseStatusException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Lỗi đọc phản hồi Google: " + ex.getMessage());
        }
    }
}
