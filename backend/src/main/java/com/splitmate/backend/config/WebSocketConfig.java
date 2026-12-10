package com.splitmate.backend.config;

import com.splitmate.backend.websocket.GroupRealtimeHandler;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.socket.config.annotation.EnableWebSocket;
import org.springframework.web.socket.config.annotation.WebSocketConfigurer;
import org.springframework.web.socket.config.annotation.WebSocketHandlerRegistry;

@Configuration
@EnableWebSocket
public class WebSocketConfig implements WebSocketConfigurer {

    private final GroupRealtimeHandler groupRealtimeHandler;

    public WebSocketConfig(GroupRealtimeHandler groupRealtimeHandler) {
        this.groupRealtimeHandler = groupRealtimeHandler;
    }

    @Override
    public void registerWebSocketHandlers(WebSocketHandlerRegistry registry) {
        registry.addHandler(groupRealtimeHandler, "/ws/groups")
                .setAllowedOriginPatterns("*");
    }
}
