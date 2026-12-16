package com.splitmate.backend.repository;

import com.splitmate.backend.entity.GroupMember;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface GroupMemberRepository extends JpaRepository<GroupMember, UUID> {
    @EntityGraph(attributePaths = {"user"})
    List<GroupMember> findByGroupId(UUID groupId);

    @EntityGraph(attributePaths = {"user"})
    Optional<GroupMember> findByGroupIdAndUserId(UUID groupId, UUID userId);

    @EntityGraph(attributePaths = {"group"})
    List<GroupMember> findByUserId(UUID userId);

    boolean existsByGroupIdAndUserId(UUID groupId, UUID userId);

    long countByGroupIdAndRole(UUID groupId, GroupMember.Role role);
}
