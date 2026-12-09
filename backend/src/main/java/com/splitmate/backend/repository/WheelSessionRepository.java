package com.splitmate.backend.repository;

import com.splitmate.backend.entity.WheelSession;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface WheelSessionRepository extends JpaRepository<WheelSession, UUID> {
    List<WheelSession> findByGroupIdOrderByCreatedAtDesc(UUID groupId);
}
