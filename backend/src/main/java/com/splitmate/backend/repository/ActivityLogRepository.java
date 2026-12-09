package com.splitmate.backend.repository;

import com.splitmate.backend.entity.ActivityLog;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface ActivityLogRepository extends JpaRepository<ActivityLog, UUID> {
    List<ActivityLog> findByGroupIdOrderByCreatedAtDesc(UUID groupId);
}
