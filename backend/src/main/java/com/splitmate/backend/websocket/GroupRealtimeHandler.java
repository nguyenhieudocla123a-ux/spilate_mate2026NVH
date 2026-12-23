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
    private final Set<WebSocketSession> allSessions = ConcurrentHashMap.newKeySet();
    private final Map<String, Set<WebSocketSession>> groupRooms = new ConcurrentHashMap<>();
    private final Map<String, Set<String>> sessionGroups = new ConcurrentHashMap<>();
    private final Map<String, Map<String, Map<String, String>>> wheelViewers = new ConcurrentHashMap<>();
    private final Map<String, ActiveSpin> activeSpins = new ConcurrentHashMap<>();
    private final Map<String, Map<String, Object>> latestWheelStates = new ConcurrentHashMap<>();

    private record ActiveSpin(Map<String, Object> event, long startedAtMs, long durationMs) {}

    @Override
    public void afterConnectionEstablished(WebSocketSession session) {
        allSessions.add(session);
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
                        String gName = root.path("groupName").asText("");
                        if (!gName.isBlank()) event.put("groupName", gName);
                        String eventId = root.path("eventId").asText("").trim();
                        if (!eventId.isBlank()) event.put("eventId", eventId);
                        String eventTitle = root.path("eventTitle").asText("").trim();
                        if (!eventTitle.isBlank()) event.put("eventTitle", eventTitle);
                        String hostAvatar = root.path("hostAvatarUrl").asText("");
                        if (!hostAvatar.isBlank()) event.put("hostAvatarUrl", hostAvatar);
                        event.put("actorName", root.path("spinnerName").asText("Thành viên"));
                        event.put("billMode", root.path("billMode").asText("100"));
                        event.put("customPercent", root.path("customPercent").asText("30"));
                        event.put("winnerName", root.path("winnerName").asText(""));
                        event.put("extraSpins", root.path("extraSpins").asInt(6));
                        event.put("stopAngleDeg", root.path("stopAngleDeg").asDouble(0));
                        long durationMs = Math.max(800, Math.min(10000, root.path("durationMs").asLong(3800)));
                        event.put("durationMs", durationMs);
                        JsonNode weightsNode = root.path("weights");
                        if (weightsNode.isObject()) {
                            event.put("weights", objectMapper.treeToValue(weightsNode, LinkedHashMap.class));
                        }
                        JsonNode excludedNode = root.path("excludedMembers");
                        if (excludedNode.isArray()) {
                            event.put("excludedMembers", objectMapper.treeToValue(excludedNode, ArrayList.class));
                        }
                        event.put("timestamp", Instant.now().toString());
                        activeSpins.put(groupId, new ActiveSpin(new LinkedHashMap<>(event), System.currentTimeMillis(), durationMs));
                        broadcastRaw(groupId, event, session.getId());
                    }
                }
                case "WHEEL_INVITE" -> {
                    String groupId = root.path("groupId").asText("").trim();
                    if (!groupId.isBlank()) {
                        String hostName = root.path("hostName").asText("Thành viên");
                        String groupName = root.path("groupName").asText("nhóm");
                        String eventId = root.path("eventId").asText("").trim();
                        String eventTitle = root.path("eventTitle").asText("").trim();
                        Map<String, Object> event = new LinkedHashMap<>();
                        event.put("type", "WHEEL_INVITE");
                        event.put("groupId", groupId);
                        event.put("groupName", groupName);
                        if (!eventId.isBlank()) event.put("eventId", eventId);
                        if (!eventTitle.isBlank()) event.put("eventTitle", eventTitle);
                        event.put("actorName", hostName);
                        event.put("hostAvatarUrl", root.path("hostAvatarUrl").asText(""));
                        String inviteMsg = !eventTitle.isBlank()
                                ? hostName + " đang mở vòng quay cho \"" + eventTitle + "\" (" + groupName + ")!"
                                : hostName + " đang mở vòng quay trực tiếp ở " + groupName + "!";
                        event.put("message", inviteMsg);
                        event.put("timestamp", Instant.now().toString());
                        broadcastRaw(groupId, event, session.getId());
                    }
                }
                case "WHEEL_JOIN" -> {
                    String groupId = root.path("groupId").asText("").trim();
                    if (!groupId.isBlank()) {
                        subscribeSession(session, List.of(groupId));
                        Map<String, String> viewer = new LinkedHashMap<>();
                        viewer.put("sessionId", session.getId());
                        viewer.put("userId", root.path("userId").asText(""));
                        viewer.put("name", root.path("userName").asText("Thành viên"));
                        viewer.put("avatarUrl", root.path("avatarUrl").asText(""));
                        wheelViewers
                                .computeIfAbsent(groupId, k -> new ConcurrentHashMap<>())
                                .put(session.getId(), viewer);
                        broadcastViewers(groupId);

                        Map<String, Object> savedState = latestWheelStates.get(groupId);
                        if (savedState != null) {
                            sendJson(session, savedState);
                        }

                        ActiveSpin active = activeSpins.get(groupId);
                        if (active != null) {
                            long elapsed = System.currentTimeMillis() - active.startedAtMs();
                            if (elapsed >= 0 && elapsed < active.durationMs() + 1000) {
                                Map<String, Object> syncEvent = new LinkedHashMap<>(active.event());
                                syncEvent.put("elapsedMs", elapsed);
                                sendJson(session, syncEvent);
                            } else {
                                activeSpins.remove(groupId, active);
                            }
                        }
                    }
                }
                case "WHEEL_LEAVE" -> {
                    String groupId = root.path("groupId").asText("").trim();
                    if (!groupId.isBlank()) {
                        removeViewerFromGroup(groupId, session.getId());
                    }
                }
                case "WHEEL_STATE_SYNC" -> {
                    String groupId = root.path("groupId").asText("").trim();
                    if (!groupId.isBlank()) {
                        Map<String, Object> state = new LinkedHashMap<>();
                        state.put("type", "WHEEL_STATE_SYNC");
                        state.put("groupId", groupId);
                        String eventId = root.path("eventId").asText("").trim();
                        if (!eventId.isBlank()) state.put("eventId", eventId);
                        String eventTitle = root.path("eventTitle").asText("").trim();
                        if (!eventTitle.isBlank()) state.put("eventTitle", eventTitle);
                        state.put("billMode", root.path("billMode").asText("100"));
                        state.put("customPercent", root.path("customPercent").asText("30"));
                        if (root.path("closeWinnerModal").asBoolean(false)) {
                            state.put("closeWinnerModal", true);
                        }
                        String lockReason = root.path("lockReason").asText("").trim();
                        if (!lockReason.isBlank()) {
                            state.put("lockReason", lockReason);
                        }
                        JsonNode weightsNode = root.path("weights");
                        if (weightsNode.isObject()) {
                            state.put("weights", objectMapper.treeToValue(weightsNode, LinkedHashMap.class));
                        }
                        JsonNode excludedNode = root.path("excludedMembers");
                        if (excludedNode.isArray()) {
                            state.put("excludedMembers", objectMapper.treeToValue(excludedNode, ArrayList.class));
                        }
                        state.put("timestamp", Instant.now().toString());
                        latestWheelStates.put(groupId, state);
                        broadcastRaw(groupId, state, session.getId());
                    }
                }
                case "WHEEL_END" -> {
                    String groupId = root.path("groupId").asText("").trim();
                    if (!groupId.isBlank()) {
                        activeSpins.remove(groupId);
                        latestWheelStates.remove(groupId);
                        wheelViewers.remove(groupId);
                        broadcastViewers(groupId);
                        String actorName = root.path("actorName").asText("Trưởng nhóm");
                        Map<String, Object> event = new LinkedHashMap<>();
                        event.put("type", "WHEEL_END");
                        event.put("groupId", groupId);
                        event.put("actorName", actorName);
                        event.put("message", actorName + " đã kết thúc vòng quay trực tiếp!");
                        event.put("timestamp", Instant.now().toString());
                        broadcastRaw(groupId, event, session.getId());
                    }
                }
                case "WHEEL_REACTION" -> {
                    String groupId = root.path("groupId").asText("").trim();
                    String emoji = root.path("emoji").asText("").trim();
                    if (!groupId.isBlank() && !emoji.isBlank()) {
                        Map<String, Object> event = new LinkedHashMap<>();
                        event.put("type", "WHEEL_REACTION");
                        event.put("groupId", groupId);
                        event.put("actorName", root.path("actorName").asText("Thành viên"));
                        String hostAvatar = root.path("hostAvatarUrl").asText("");
                        if (!hostAvatar.isBlank()) event.put("hostAvatarUrl", hostAvatar);
                        event.put("emoji", emoji);
                        String msg = root.path("message").asText("");
                        if (!msg.isBlank()) event.put("message", msg);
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
        if ("WHEEL_SPIN_RESULT".equals(type)) {
            activeSpins.remove(groupId.toString());
        }
        Map<String, Object> event = new LinkedHashMap<>();
        event.put("type", type);
        event.put("groupId", groupId.toString());
        if (actorName != null) event.put("actorName", actorName);
        if (message != null) event.put("message", message);
        if (payload != null) event.put("payload", payload);
        event.put("timestamp", Instant.now().toString());
        broadcastRaw(groupId.toString(), event, null);
    }

    public void broadcastGlobal(String type, String actorName, String message, Object payload) {
        if (allSessions.isEmpty()) return;
        Map<String, Object> event = new LinkedHashMap<>();
        event.put("type", type);
        if (actorName != null) event.put("actorName", actorName);
        if (message != null) event.put("message", message);
        if (payload != null) event.put("payload", payload);
        event.put("timestamp", Instant.now().toString());

        String json;
        try {
            json = objectMapper.writeValueAsString(event);
        } catch (Exception ex) {
            return;
        }
        TextMessage textMsg = new TextMessage(json);
        for (WebSocketSession peer : allSessions) {
            if (!peer.isOpen()) {
                allSessions.remove(peer);
                continue;
            }
            sendSynchronized(peer, textMsg);
        }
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
        allSessions.remove(session);
        Set<String> joined = sessionGroups.remove(session.getId());
        if (joined != null) {
            for (String gid : joined) {
                removeViewerFromGroup(gid, session.getId());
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

    private void removeViewerFromGroup(String groupId, String sessionId) {
        Map<String, Map<String, String>> viewers = wheelViewers.get(groupId);
        if (viewers != null && viewers.remove(sessionId) != null) {
            if (viewers.isEmpty()) {
                wheelViewers.remove(groupId, viewers);
            }
            broadcastViewers(groupId);
        }
    }

    private void broadcastViewers(String groupId) {
        Map<String, Map<String, String>> viewers = wheelViewers.get(groupId);
        List<Map<String, String>> list = viewers == null ? List.of() : new ArrayList<>(viewers.values());
        Map<String, Object> event = new LinkedHashMap<>();
        event.put("type", "WHEEL_VIEWERS_UPDATED");
        event.put("groupId", groupId);
        event.put("viewers", list);
        event.put("timestamp", Instant.now().toString());
        broadcastRaw(groupId, event, null);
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
