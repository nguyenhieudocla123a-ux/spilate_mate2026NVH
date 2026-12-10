package com.splitmate.backend.websocket;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.TextWebSocketHandler;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.net.URI;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Native WebSocket handler for realtime group updates (expenses, settlements, photos)
 * and synchronized Lucky Wheel spins at /ws/groups.
 */
@Component
public class GroupRealtimeHandler extends TextWebSocketHandler {

    private static final Logger log = LoggerFactory.getLogger(GroupRealtimeHandler.class);

    private final ObjectMapper objectMapper = new ObjectMapper();
    private final Map<String, Set<WebSocketSession>> groupRooms = new ConcurrentHashMap<>();
    private final Map<String, Set<String>> sessionGroups = new ConcurrentHashMap<>();

    @Override
    public void afterConnectionEstablished(WebSocketSession session) {
        sessionGroups.put(session.getId(), ConcurrentHashMap.newKeySet());
        String initialGroup = extractQueryParam(session.getUri(), "groupId");
        if (initialGroup != null && !initialGroup.isBlank()) {
            subscribeSession(session, List.of(initialGroup));
        }
        sendJson(session, Map.of(
                "type", "CONNECTED",
                "sessionId", session.getId(),
                "timestamp", Instant.now().toString()
        ));
    }

    @Override
    protected void handleTextMessage(WebSocketSession session, TextMessage message) {
        try {
            JsonNode root = objectMapper.readTree(message.getPayload());
            String type = root.path("type").asText("");
            switch (type) {
                case "SUBSCRIBE" -> {
                    List<String> ids = new ArrayList<>();
                    JsonNode arr = root.path("groupIds");
                    if (arr.isArray()) {
                        for (JsonNode n : arr) {
                            String gid = n.asText("").trim();
                            if (!gid.isBlank()) ids.add(gid);
                        }
                    }
                    String single = root.path("groupId").asText("").trim();
                    if (!single.isBlank()) ids.add(single);
                    subscribeSession(session, ids);
                }
                case "WHEEL_SPIN_START" -> {
                    String groupId = root.path("groupId").asText("").trim();
                    if (!groupId.isBlank()) {
                        Map<String, Object> event = new LinkedHashMap<>();
                        event.put("type", "WHEEL_SPIN_START");
                        event.put("groupId", groupId);
                        event.put("actorName", root.path("spinnerName").asText("Thành viên"));
                        event.put("billMode", root.path("billMode").asText("100"));
                        event.put("customPercent", root.path("customPercent").asText("30"));
                        event.put("winnerName", root.path("winnerName").asText(""));
                        event.put("extraSpins", root.path("extraSpins").asInt(6));
                        event.put("stopAngleDeg", root.path("stopAngleDeg").asDouble(0));
                        event.put("timestamp", Instant.now().toString());
                        broadcastRaw(groupId, event, session.getId());
                    }
                }
                case "PING" -> sendJson(session, Map.of("type", "PONG", "timestamp", Instant.now().toString()));
                default -> {
                    // Ignore unknown client event types safely
                }
            }
        } catch (Exception ex) {
            log.debug("Ignoring malformed WS frame from {}: {}", session.getId(), ex.getMessage());
        }
    }

    @Override
    public void afterConnectionClosed(WebSocketSession session, CloseStatus status) {
        cleanupSession(session);
    }

    @Override
    public void handleTransportError(WebSocketSession session, Throwable exception) {
        cleanupSession(session);
    }

    public void broadcastToGroup(UUID groupId, String type, String actorName, String message, Object payload) {
        if (groupId == null) return;
        Map<String, Object> event = new LinkedHashMap<>();
        event.put("type", type);
        event.put("groupId", groupId.toString());
        if (actorName != null) event.put("actorName", actorName);
        if (message != null) event.put("message", message);
        if (payload != null) event.put("payload", payload);
        event.put("timestamp", Instant.now().toString());
        broadcastRaw(groupId.toString(), event, null);
    }

    private void broadcastRaw(String groupId, Map<String, Object> event, String excludeSessionId) {
        Set<WebSocketSession> room = groupRooms.get(groupId);
        if (room == null || room.isEmpty()) return;

        String json;
        try {
            json = objectMapper.writeValueAsString(event);
        } catch (Exception ex) {
            return;
        }

        TextMessage textMsg = new TextMessage(json);
        for (WebSocketSession peer : room) {
            if (excludeSessionId != null && excludeSessionId.equals(peer.getId())) continue;
            if (!peer.isOpen()) {
                room.remove(peer);
                continue;
            }
            sendSynchronized(peer, textMsg);
        }
    }

    private void subscribeSession(WebSocketSession session, List<String> groupIds) {
        Set<String> joined = sessionGroups.computeIfAbsent(session.getId(), k -> ConcurrentHashMap.newKeySet());
        for (String gid : groupIds) {
            groupRooms.computeIfAbsent(gid, k -> ConcurrentHashMap.newKeySet()).add(session);
            joined.add(gid);
        }
    }

    private void cleanupSession(WebSocketSession session) {
        Set<String> joined = sessionGroups.remove(session.getId());
        if (joined != null) {
            for (String gid : joined) {
                Set<WebSocketSession> room = groupRooms.get(gid);
                if (room != null) {
                    room.remove(session);
                    if (room.isEmpty()) {
                        groupRooms.remove(gid, room);
                    }
                }
            }
        }
    }

    private void sendJson(WebSocketSession session, Map<String, Object> payload) {
        if (!session.isOpen()) return;
        try {
            sendSynchronized(session, new TextMessage(objectMapper.writeValueAsString(payload)));
        } catch (Exception ignored) {
        }
    }

    private void sendSynchronized(WebSocketSession session, TextMessage message) {
        synchronized (session) {
            try {
                if (session.isOpen()) {
                    session.sendMessage(message);
                }
            } catch (Exception ex) {
                log.debug("Failed to send WS message to {}: {}", session.getId(), ex.getMessage());
            }
        }
    }

    private String extractQueryParam(URI uri, String key) {
        if (uri == null || uri.getQuery() == null) return null;
        for (String pair : uri.getQuery().split("&")) {
            int eq = pair.indexOf('=');
            if (eq > 0 && key.equals(pair.substring(0, eq))) {
                return pair.substring(eq + 1);
            }
        }
        return null;
    }
}
