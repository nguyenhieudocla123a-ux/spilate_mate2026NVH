package com.splitmate.backend.websocket;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketExtension;
import org.springframework.web.socket.WebSocketMessage;
import org.springframework.web.socket.WebSocketSession;

import java.net.InetSocketAddress;
import java.net.URI;
import java.security.Principal;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;

class GroupRealtimeHandlerTest {

    private static class FakeSession implements WebSocketSession {
        final String id;
        final URI uri;
        final List<String> sentPayloads = new ArrayList<>();
        boolean open = true;

        FakeSession(String id, String query) {
            this.id = id;
            this.uri = URI.create("ws://localhost:8080/ws/groups" + (query != null ? "?" + query : ""));
        }

        @Override public String getId() { return id; }
        @Override public URI getUri() { return uri; }
        @Override public HttpHeaders getHandshakeHeaders() { return new HttpHeaders(); }
        @Override public Map<String, Object> getAttributes() { return Map.of(); }
        @Override public Principal getPrincipal() { return null; }
        @Override public InetSocketAddress getLocalAddress() { return null; }
        @Override public InetSocketAddress getRemoteAddress() { return null; }
        @Override public String getAcceptedProtocol() { return null; }
        @Override public void setTextMessageSizeLimit(int messageSizeLimit) {}
        @Override public int getTextMessageSizeLimit() { return 65536; }
        @Override public void setBinaryMessageSizeLimit(int messageSizeLimit) {}
        @Override public int getBinaryMessageSizeLimit() { return 65536; }
        @Override public List<WebSocketExtension> getExtensions() { return List.of(); }
        @Override public void sendMessage(WebSocketMessage<?> message) {
            sentPayloads.add(String.valueOf(message.getPayload()));
        }
        @Override public boolean isOpen() { return open; }
        @Override public void close() { open = false; }
        @Override public void close(CloseStatus status) { open = false; }
    }

    @Test
    void subscribesAndBroadcastsExpenseAndWheelSpinToRoomPeersOnly() {
        GroupRealtimeHandler handler = new GroupRealtimeHandler();
        UUID groupA = UUID.randomUUID();
        UUID groupB = UUID.randomUUID();

        FakeSession alice = new FakeSession("s1", "groupId=" + groupA);
        FakeSession bob = new FakeSession("s2", null);
        FakeSession charlie = new FakeSession("s3", "groupId=" + groupB);

        handler.afterConnectionEstablished(alice);
        handler.afterConnectionEstablished(bob);
        handler.afterConnectionEstablished(charlie);

        handler.handleTextMessage(bob, new TextMessage("{\"type\":\"SUBSCRIBE\",\"groupIds\":[\"" + groupA + "\"]}"));

        // Broadcast expense event to groupA -> Alice & Bob receive, Charlie does not
        handler.broadcastToGroup(groupA, "EXPENSE_CREATED", "An", "An vừa thêm bill", Map.of("totalAmount", 150000));
        assertTrue(alice.sentPayloads.stream().anyMatch(p -> p.contains("EXPENSE_CREATED")));
        assertTrue(bob.sentPayloads.stream().anyMatch(p -> p.contains("EXPENSE_CREATED")));
        assertFalse(charlie.sentPayloads.stream().anyMatch(p -> p.contains("EXPENSE_CREATED")));

        // Wheel spin from Alice -> echoed to Bob (excluding sender Alice), not Charlie
        int aliceBefore = alice.sentPayloads.size();
        handler.handleTextMessage(alice, new TextMessage(
                "{\"type\":\"WHEEL_SPIN_START\",\"groupId\":\"" + groupA + "\",\"spinnerName\":\"An\",\"winnerName\":\"Bình\",\"weights\":{\"An\":2,\"Bình\":1},\"stopAngleDeg\":215.5,\"durationMs\":1900}"
        ));
        assertEquals(aliceBefore, alice.sentPayloads.size());
        assertTrue(bob.sentPayloads.stream().anyMatch(p ->
                p.contains("WHEEL_SPIN_START") && p.contains("215.5") && p.contains("1900") && p.contains("weights") && p.contains("Bình")));
        assertFalse(charlie.sentPayloads.stream().anyMatch(p -> p.contains("WHEEL_SPIN_START")));

        // Late viewer Dave joins via WHEEL_JOIN mid-spin -> receives active WHEEL_SPIN_START with elapsedMs
        FakeSession dave = new FakeSession("s4", null);
        handler.afterConnectionEstablished(dave);
        handler.handleTextMessage(dave, new TextMessage(
                "{\"type\":\"WHEEL_JOIN\",\"groupId\":\"" + groupA + "\",\"userId\":\"u4\",\"userName\":\"Dũng\"}"
        ));
        assertTrue(dave.sentPayloads.stream().anyMatch(p ->
                p.contains("WHEEL_SPIN_START") && p.contains("elapsedMs") && p.contains("1900") && p.contains("Bình")));

        // Wheel invite & viewer tracking
        handler.handleTextMessage(alice, new TextMessage(
                "{\"type\":\"WHEEL_INVITE\",\"groupId\":\"" + groupA + "\",\"groupName\":\"Est\",\"hostName\":\"An\"}"
        ));
        assertTrue(bob.sentPayloads.stream().anyMatch(p -> p.contains("WHEEL_INVITE") && p.contains("Est")));

        handler.handleTextMessage(bob, new TextMessage(
                "{\"type\":\"WHEEL_JOIN\",\"groupId\":\"" + groupA + "\",\"userId\":\"u2\",\"userName\":\"Bình\"}"
        ));
        assertTrue(alice.sentPayloads.stream().anyMatch(p -> p.contains("WHEEL_VIEWERS_UPDATED") && p.contains("Bình")));

        handler.handleTextMessage(bob, new TextMessage(
                "{\"type\":\"WHEEL_LEAVE\",\"groupId\":\"" + groupA + "\"}"
        ));
        String lastAlice = alice.sentPayloads.get(alice.sentPayloads.size() - 1);
        assertTrue(lastAlice.contains("WHEEL_VIEWERS_UPDATED") && !lastAlice.contains("Bình"));

        // Wheel reaction from Alice -> echoed to Bob, not Charlie
        handler.handleTextMessage(alice, new TextMessage(
                "{\"type\":\"WHEEL_REACTION\",\"groupId\":\"" + groupA + "\",\"actorName\":\"An\",\"emoji\":\"🔥\",\"message\":\"Thả 🔥 cổ vũ!\"}"
        ));
        assertTrue(bob.sentPayloads.stream().anyMatch(p -> p.contains("WHEEL_REACTION") && p.contains("🔥")));
        assertFalse(charlie.sentPayloads.stream().anyMatch(p -> p.contains("WHEEL_REACTION")));
    }
}
