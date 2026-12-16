package com.splitmate.backend.controller;

import com.splitmate.backend.entity.ActivityLog;
import com.splitmate.backend.entity.GroupMember;
import com.splitmate.backend.repository.ActivityLogRepository;
import com.splitmate.backend.repository.GroupMemberRepository;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/notifications")
public class NotificationController {

    private final ActivityLogRepository activityRepo;
    private final GroupMemberRepository memberRepo;

    public NotificationController(ActivityLogRepository activityRepo, GroupMemberRepository memberRepo) {
        this.activityRepo = activityRepo;
        this.memberRepo = memberRepo;
    }

    public record NotificationItemResponse(
            UUID id,
            UUID groupId,
            String groupName,
            String actorName,
            String action,
            String message,
            Instant createdAt
    ) {}

    @GetMapping
    @Transactional(readOnly = true)
    public List<NotificationItemResponse> listMyNotifications(@AuthenticationPrincipal UUID userId) {
        if (userId == null) {
            return List.of();
        }
        Set<UUID> groupIds = memberRepo.findByUserId(userId).stream()
                .map(GroupMember::getGroup)
                .filter(g -> g != null && g.getId() != null)
                .map(g -> g.getId())
                .collect(Collectors.toSet());

        if (groupIds.isEmpty()) {
            return List.of();
        }

        return activityRepo.findTop40ByGroupIdInOrderByCreatedAtDesc(groupIds).stream()
                .map(this::toResponse)
                .toList();
    }

    private NotificationItemResponse toResponse(ActivityLog log) {
        return new NotificationItemResponse(
                log.getId(),
                log.getGroup().getId(),
                log.getGroup().getName(),
                log.getActorName(),
                log.getAction(),
                log.getDescription(),
                log.getCreatedAt()
        );
    }
}
