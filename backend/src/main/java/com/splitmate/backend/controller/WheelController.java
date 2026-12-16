package com.splitmate.backend.controller;

import com.splitmate.backend.entity.ActivityLog;
import com.splitmate.backend.entity.ExpenseGroup;
import com.splitmate.backend.entity.GroupMember;
import com.splitmate.backend.entity.WheelSession;
import com.splitmate.backend.repository.ActivityLogRepository;
import com.splitmate.backend.repository.ExpenseGroupRepository;
import com.splitmate.backend.repository.GroupMemberRepository;
import com.splitmate.backend.repository.WheelSessionRepository;
import com.splitmate.backend.websocket.GroupRealtimeHandler;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/groups/{groupId}/wheel")
public class WheelController {

    private final ExpenseGroupRepository groupRepo;
    private final GroupMemberRepository memberRepo;
    private final WheelSessionRepository wheelRepo;
    private final ActivityLogRepository activityRepo;
    private final GroupRealtimeHandler realtimeHandler;

    public WheelController(
            ExpenseGroupRepository groupRepo,
            GroupMemberRepository memberRepo,
            WheelSessionRepository wheelRepo,
            ActivityLogRepository activityRepo,
            GroupRealtimeHandler realtimeHandler
    ) {
        this.groupRepo = groupRepo;
        this.memberRepo = memberRepo;
        this.wheelRepo = wheelRepo;
        this.activityRepo = activityRepo;
        this.realtimeHandler = realtimeHandler;
    }

    public record WheelInviteRequest(String hostName, String hostAvatarUrl) {}

    public record SaveWheelRequest(
            @NotNull UUID winnerMemberId,
            @NotNull WheelSession.Mode mode,
            BigDecimal amount
    ) {}

    public record WheelSessionResponse(
            UUID id,
            UUID groupId,
            UUID winnerMemberId,
            String winnerName,
            WheelSession.Mode mode,
            BigDecimal amount,
            Instant createdAt
    ) {}

    @GetMapping
    @Transactional(readOnly = true)
    public List<WheelSessionResponse> listHistory(@PathVariable UUID groupId) {
        return wheelRepo.findByGroupIdOrderByCreatedAtDesc(groupId).stream()
                .map(s -> new WheelSessionResponse(
                        s.getId(),
                        groupId,
                        s.getWinnerMember().getId(),
                        s.getWinnerMember().getDisplayName(),
                        s.getMode(),
                        s.getAmount(),
                        s.getCreatedAt()
                ))
                .toList();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public WheelSessionResponse saveSpin(@PathVariable UUID groupId, @Valid @RequestBody SaveWheelRequest req) {
        ExpenseGroup group = groupRepo.findById(groupId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Group not found"));
        GroupMember winner = memberRepo.findById(req.winnerMemberId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Winner member not found"));

        WheelSession session = new WheelSession();
        session.setGroup(group);
        session.setWinnerMember(winner);
        session.setMode(req.mode());
        session.setAmount(req.amount());
        WheelSession saved = wheelRepo.save(session);

        String desc = winner.getDisplayName() + " vừa trúng vòng quay ở nhóm " + group.getName() + " (" + req.mode() + ")";
        ActivityLog log = new ActivityLog();
        log.setGroup(group);
        log.setActorName(winner.getDisplayName());
        log.setAction("WHEEL_SPIN_RESULT");
        log.setDescription(desc);
        activityRepo.save(log);

        realtimeHandler.broadcastToGroup(
                groupId,
                "WHEEL_SPIN_RESULT",
                winner.getDisplayName(),
                desc,
                Map.of("sessionId", saved.getId(), "winnerName", winner.getDisplayName(), "mode", req.mode().name(), "groupName", group.getName())
        );
        return new WheelSessionResponse(
                saved.getId(),
                group.getId(),
                winner.getId(),
                winner.getDisplayName(),
                saved.getMode(),
                saved.getAmount(),
                saved.getCreatedAt()
        );
    }

    @PostMapping("/invite")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public Map<String, Object> sendWheelInvite(@PathVariable UUID groupId, @RequestBody(required = false) WheelInviteRequest req) {
        ExpenseGroup group = groupRepo.findById(groupId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Group not found"));
        String hostName = (req != null && req.hostName() != null && !req.hostName().isBlank())
                ? req.hostName().trim()
                : "Thành viên";
        String msg = hostName + " đang mời cả nhóm vào xem vòng quay trực tiếp ở " + group.getName() + "!";

        ActivityLog log = new ActivityLog();
        log.setGroup(group);
        log.setActorName(hostName);
        log.setAction("WHEEL_INVITE");
        log.setDescription(msg);
        ActivityLog savedLog = activityRepo.save(log);

        realtimeHandler.broadcastToGroup(
                groupId,
                "WHEEL_INVITE",
                hostName,
                msg,
                Map.of(
                        "notificationId", savedLog.getId(),
                        "groupName", group.getName(),
                        "hostAvatarUrl", req != null && req.hostAvatarUrl() != null ? req.hostAvatarUrl() : ""
                )
        );
        return Map.of("id", savedLog.getId(), "message", msg);
    }
}
