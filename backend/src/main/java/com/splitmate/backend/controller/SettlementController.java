package com.splitmate.backend.controller;

import com.splitmate.backend.entity.ActivityLog;
import com.splitmate.backend.entity.ExpenseGroup;
import com.splitmate.backend.entity.GroupMember;
import com.splitmate.backend.entity.Settlement;
import com.splitmate.backend.repository.ActivityLogRepository;
import com.splitmate.backend.repository.ExpenseGroupRepository;
import com.splitmate.backend.repository.GroupMemberRepository;
import com.splitmate.backend.repository.SettlementRepository;
import com.splitmate.backend.websocket.GroupRealtimeHandler;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/groups/{groupId}/settlements")
public class SettlementController {

    private final ExpenseGroupRepository groupRepo;
    private final GroupMemberRepository memberRepo;
    private final SettlementRepository settlementRepo;
    private final ActivityLogRepository activityRepo;
    private final GroupRealtimeHandler realtimeHandler;

    public SettlementController(
            ExpenseGroupRepository groupRepo,
            GroupMemberRepository memberRepo,
            SettlementRepository settlementRepo,
            ActivityLogRepository activityRepo,
            GroupRealtimeHandler realtimeHandler
    ) {
        this.groupRepo = groupRepo;
        this.memberRepo = memberRepo;
        this.settlementRepo = settlementRepo;
        this.activityRepo = activityRepo;
        this.realtimeHandler = realtimeHandler;
    }

    public record CreateSettlementRequest(
            @NotNull UUID fromMemberId,
            @NotNull UUID toMemberId,
            @NotNull BigDecimal amount,
            boolean autoConfirm
    ) {}

    @GetMapping
    public List<Settlement> listSettlements(@PathVariable UUID groupId) {
        return settlementRepo.findByGroupIdOrderByCreatedAtDesc(groupId);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public Settlement createSettlement(@PathVariable UUID groupId, @Valid @RequestBody CreateSettlementRequest req) {
        ExpenseGroup group = groupRepo.findById(groupId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Group not found"));
        GroupMember from = memberRepo.findById(req.fromMemberId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Sender member not found"));
        GroupMember to = memberRepo.findById(req.toMemberId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Recipient member not found"));

        Settlement settlement = new Settlement();
        settlement.setGroup(group);
        settlement.setFromMember(from);
        settlement.setToMember(to);
        settlement.setAmount(req.amount());
        settlement.setStatus(req.autoConfirm() ? Settlement.Status.CONFIRMED : Settlement.Status.PENDING);
        Settlement saved = settlementRepo.save(settlement);

        ActivityLog log = new ActivityLog();
        log.setGroup(group);
        log.setActorName(from.getDisplayName());
        log.setAction("SETTLEMENT_CREATED");
        log.setDescription(from.getDisplayName() + " đã chuyển " + req.amount().toPlainString() + "đ cho " + to.getDisplayName());
        activityRepo.save(log);

        realtimeHandler.broadcastToGroup(
                groupId,
                "SETTLEMENT_UPDATED",
                from.getDisplayName(),
                from.getDisplayName() + " đã thanh toán cho " + to.getDisplayName(),
                Map.of("settlementId", saved.getId(), "amount", saved.getAmount())
        );

        return saved;
    }

    @PatchMapping("/{settlementId}/confirm")
    @Transactional
    public Settlement confirmSettlement(@PathVariable UUID groupId, @PathVariable UUID settlementId) {
        Settlement settlement = settlementRepo.findById(settlementId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Settlement not found"));
        if (!settlement.getGroup().getId().equals(groupId)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Settlement does not belong to group");
        }
        settlement.setStatus(Settlement.Status.CONFIRMED);
        Settlement saved = settlementRepo.save(settlement);

        ActivityLog log = new ActivityLog();
        log.setGroup(settlement.getGroup());
        log.setActorName(settlement.getToMember().getDisplayName());
        log.setAction("SETTLEMENT_CONFIRMED");
        log.setDescription(settlement.getToMember().getDisplayName() + " xác nhận đã nhận " + settlement.getAmount().toPlainString() + "đ từ " + settlement.getFromMember().getDisplayName());
        activityRepo.save(log);

        realtimeHandler.broadcastToGroup(
                groupId,
                "SETTLEMENT_UPDATED",
                settlement.getToMember().getDisplayName(),
                settlement.getToMember().getDisplayName() + " đã xác nhận nhận tiền từ " + settlement.getFromMember().getDisplayName(),
                Map.of("settlementId", saved.getId(), "amount", saved.getAmount())
        );

        return saved;
    }
}
