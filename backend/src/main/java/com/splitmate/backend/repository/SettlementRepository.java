package com.splitmate.backend.repository;

import com.splitmate.backend.entity.Settlement;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface SettlementRepository extends JpaRepository<Settlement, UUID> {
    List<Settlement> findByGroupIdOrderByCreatedAtDesc(UUID groupId);
}
