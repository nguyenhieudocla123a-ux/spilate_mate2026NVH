package com.splitmate.backend.repository;

import com.splitmate.backend.entity.ExpenseGroup;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;
import java.util.UUID;

public interface ExpenseGroupRepository extends JpaRepository<ExpenseGroup, UUID> {
    Optional<ExpenseGroup> findByInviteCode(String inviteCode);
}
