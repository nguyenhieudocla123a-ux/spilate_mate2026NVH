package com.splitmate.backend.controller;

import com.splitmate.backend.entity.*;
import com.splitmate.backend.repository.*;
import com.splitmate.backend.service.DebtSimplificationService;
import com.splitmate.backend.service.VietQrService;
import com.splitmate.backend.websocket.GroupRealtimeHandler;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.util.*;

@RestController
@RequestMapping("/api/groups")
public class GroupController {

    private final ExpenseGroupRepository groupRepo;
    private final GroupMemberRepository memberRepo;
    private final ExpenseRepository expenseRepo;
    private final ExpenseSplitRepository splitRepo;
    private final SettlementRepository settlementRepo;
    private final UserRepository userRepo;
    private final ActivityLogRepository activityLogRepo;
    private final WheelSessionRepository wheelSessionRepo;
    private final DebtSimplificationService debtService;
    private final VietQrService vietQrService;
    private final GroupRealtimeHandler realtimeHandler;

    public GroupController(
            ExpenseGroupRepository groupRepo,
            GroupMemberRepository memberRepo,
            ExpenseRepository expenseRepo,
            ExpenseSplitRepository splitRepo,
            SettlementRepository settlementRepo,
            UserRepository userRepo,
            ActivityLogRepository activityLogRepo,
            WheelSessionRepository wheelSessionRepo,
            DebtSimplificationService debtService,
            VietQrService vietQrService,
            GroupRealtimeHandler realtimeHandler
    ) {
        this.groupRepo = groupRepo;
        this.memberRepo = memberRepo;
        this.expenseRepo = expenseRepo;
        this.splitRepo = splitRepo;
        this.settlementRepo = settlementRepo;
        this.userRepo = userRepo;
        this.activityLogRepo = activityLogRepo;
        this.wheelSessionRepo = wheelSessionRepo;
        this.debtService = debtService;
        this.vietQrService = vietQrService;
        this.realtimeHandler = realtimeHandler;
    }

    public record CreateGroupRequest(@NotBlank String name, String emoji, UUID creatorUserId, String creatorName) {}
    public record UpdateGroupRequest(@NotBlank String name, String emoji) {}
    public record AddMemberRequest(@NotBlank String displayName, UUID userId, String email) {}
    public record UpdateMemberRoleRequest(GroupMember.Role role) {}
    public record MemberUserSummary(UUID id, String name, String email, String avatarUrl) {}
    public record GroupMemberResponse(UUID id, String displayName, GroupMember.Role role, MemberUserSummary user) {}
    public record SimplifiedDebtResponse(
            UUID fromMemberId,
            String fromName,
            UUID toMemberId,
            String toName,
            BigDecimal amount,
            String toBankShortName,
            String toBankAccountNo,
            String vietQrPayload
    ) {}

    @GetMapping
    public List<ExpenseGroup> listGroups() {
        return groupRepo.findAll();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public ExpenseGroup createGroup(
            @AuthenticationPrincipal UUID actorUserId,
            @Valid @RequestBody CreateGroupRequest req
    ) {
        ExpenseGroup group = new ExpenseGroup();
        group.setName(req.name().trim());
        if (req.emoji() != null && !req.emoji().isBlank()) {
            group.setEmoji(req.emoji());
        }
        group.setInviteCode(UUID.randomUUID().toString().replace("-", "").substring(0, 8).toUpperCase());
        ExpenseGroup saved = groupRepo.save(group);

        UUID effectiveCreatorId = req.creatorUserId() != null ? req.creatorUserId() : actorUserId;
        if (req.creatorName() != null && !req.creatorName().isBlank()) {
            GroupMember admin = new GroupMember();
            admin.setGroup(saved);
            admin.setDisplayName(req.creatorName().trim());
            admin.setRole(GroupMember.Role.ADMIN);
            if (effectiveCreatorId != null) {
                userRepo.findById(effectiveCreatorId).ifPresent(admin::setUser);
            }
            memberRepo.save(admin);
        }
        realtimeHandler.broadcastGlobal(
                "GROUP_CREATED",
                req.creatorName(),
                "Nhóm mới " + saved.getName() + " vừa được tạo",
                Map.of("groupId", saved.getId(), "name", saved.getName())
        );
        return saved;
    }

    @PatchMapping("/{groupId}")
    @Transactional
    public ExpenseGroup updateGroup(
            @PathVariable UUID groupId,
            @AuthenticationPrincipal UUID actorUserId,
            @Valid @RequestBody UpdateGroupRequest req
    ) {
        requireGroupAdmin(groupId, actorUserId);
        ExpenseGroup group = groupRepo.findById(groupId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Group not found"));
        group.setName(req.name().trim());
        if (req.emoji() != null && !req.emoji().isBlank()) {
            group.setEmoji(req.emoji().trim());
        }
        ExpenseGroup saved = groupRepo.save(group);
        realtimeHandler.broadcastToGroup(
                groupId,
                "GROUP_UPDATED",
                null,
                "Trưởng nhóm vừa cập nhật thông tin nhóm " + saved.getName(),
                Map.of("groupId", saved.getId(), "name", saved.getName(), "emoji", saved.getEmoji())
        );
        return saved;
    }

    @DeleteMapping("/{groupId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    public void deleteGroup(
            @PathVariable UUID groupId,
            @AuthenticationPrincipal UUID actorUserId
    ) {
        requireGroupAdmin(groupId, actorUserId);
        ExpenseGroup group = groupRepo.findById(groupId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Group not found"));
        wheelSessionRepo.deleteAll(wheelSessionRepo.findByGroupIdOrderByCreatedAtDesc(groupId));
        activityLogRepo.deleteAll(activityLogRepo.findByGroupIdOrderByCreatedAtDesc(groupId));
        settlementRepo.deleteAll(settlementRepo.findByGroupIdOrderByCreatedAtDesc(groupId));
        splitRepo.deleteAll(splitRepo.findByExpenseGroupId(groupId));
        expenseRepo.deleteAll(expenseRepo.findByGroupIdOrderByCreatedAtDesc(groupId));
        memberRepo.deleteAll(memberRepo.findByGroupId(groupId));
        groupRepo.delete(group);
        realtimeHandler.broadcastToGroup(
                groupId,
                "GROUP_DELETED",
                null,
                "Nhóm " + group.getName() + " đã bị trưởng nhóm xoá",
                Map.of("groupId", groupId)
        );
    }

    @GetMapping("/{groupId}/members")
    @Transactional(readOnly = true)
    public List<GroupMemberResponse> listMembers(@PathVariable UUID groupId) {
        return memberRepo.findByGroupId(groupId).stream()
                .map(this::toMemberResponse)
                .toList();
    }

    @PostMapping("/{groupId}/members")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public GroupMemberResponse addMember(
            @PathVariable UUID groupId,
            @AuthenticationPrincipal UUID actorUserId,
            @Valid @RequestBody AddMemberRequest req
    ) {
        ExpenseGroup group = groupRepo.findById(groupId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Group not found"));

        boolean isSelfJoin = actorUserId != null
                && req.userId() != null
                && req.userId().equals(actorUserId)
                && (req.email() == null || req.email().isBlank());
        if (!isSelfJoin) {
            requireGroupAdmin(groupId, actorUserId);
        }

        User linkedUser = null;
        if (req.userId() != null) {
            linkedUser = userRepo.findById(req.userId()).orElse(null);
        } else if (req.email() != null && !req.email().isBlank()) {
            linkedUser = userRepo.findByEmail(req.email().trim().toLowerCase()).orElse(null);
            if (linkedUser == null) {
                throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy tài khoản với email này");
            }
        }

        if (linkedUser != null && memberRepo.existsByGroupIdAndUserId(groupId, linkedUser.getId())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Thành viên này đã ở trong nhóm");
        }

        GroupMember member = new GroupMember();
        member.setGroup(group);
        member.setDisplayName(req.displayName().trim());
        member.setRole(GroupMember.Role.MEMBER);
        if (linkedUser != null) {
            member.setUser(linkedUser);
        }
        GroupMember saved = memberRepo.save(member);
        String msg = saved.getDisplayName() + " vừa tham gia nhóm " + group.getName();
        ActivityLog log = new ActivityLog();
        log.setGroup(group);
        log.setActorName(saved.getDisplayName());
        log.setAction("MEMBER_ADDED");
        log.setDescription(msg);
        activityLogRepo.save(log);

        realtimeHandler.broadcastToGroup(
                groupId,
                "MEMBER_ADDED",
                saved.getDisplayName(),
                msg,
                Map.of("memberId", saved.getId(), "displayName", saved.getDisplayName(), "groupName", group.getName())
        );
        return toMemberResponse(saved);
    }

    @PatchMapping("/{groupId}/members/{memberId}/role")
    @Transactional
    public GroupMemberResponse updateMemberRole(
            @PathVariable UUID groupId,
            @PathVariable UUID memberId,
            @AuthenticationPrincipal UUID actorUserId,
            @RequestBody UpdateMemberRoleRequest req
    ) {
        requireGroupAdmin(groupId, actorUserId);
        if (req.role() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Role is required");
        }
        GroupMember target = memberRepo.findById(memberId)
                .filter(m -> m.getGroup().getId().equals(groupId))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Member not found"));
        if (target.getRole() == GroupMember.Role.ADMIN && req.role() == GroupMember.Role.MEMBER) {
            long adminCount = memberRepo.countByGroupIdAndRole(groupId, GroupMember.Role.ADMIN);
            if (adminCount <= 1) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "Nhóm phải có ít nhất 1 trưởng nhóm");
            }
        }
        target.setRole(req.role());
        GroupMember saved = memberRepo.save(target);
        realtimeHandler.broadcastToGroup(
                groupId,
                "GROUP_UPDATED",
                saved.getDisplayName(),
                saved.getDisplayName() + (req.role() == GroupMember.Role.ADMIN ? " đã trở thành Trưởng nhóm" : " được chuyển về Thành viên"),
                Map.of("memberId", saved.getId(), "role", saved.getRole().name())
        );
        return toMemberResponse(saved);
    }

    @DeleteMapping("/{groupId}/members/{memberId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    public void removeMember(
            @PathVariable UUID groupId,
            @PathVariable UUID memberId,
            @AuthenticationPrincipal UUID actorUserId
    ) {
        requireGroupAdmin(groupId, actorUserId);
        GroupMember target = memberRepo.findById(memberId)
                .filter(m -> m.getGroup().getId().equals(groupId))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Member not found"));
        if (target.getRole() == GroupMember.Role.ADMIN && memberRepo.countByGroupIdAndRole(groupId, GroupMember.Role.ADMIN) <= 1) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Không thể xóa trưởng nhóm duy nhất");
        }
        boolean hasExpense = expenseRepo.findByGroupIdOrderByCreatedAtDesc(groupId).stream()
                .anyMatch(e -> e.getPaidByMember().getId().equals(memberId));
        boolean hasSplit = splitRepo.findByExpenseGroupId(groupId).stream()
                .anyMatch(s -> s.getMember().getId().equals(memberId));
        boolean hasSettlement = settlementRepo.findByGroupIdOrderByCreatedAtDesc(groupId).stream()
                .anyMatch(s -> s.getFromMember().getId().equals(memberId) || s.getToMember().getId().equals(memberId));
        if (hasExpense || hasSplit || hasSettlement) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Thành viên đã có giao dịch trong nhóm nên không thể xóa");
        }
        wheelSessionRepo.deleteAll(
                wheelSessionRepo.findByGroupIdOrderByCreatedAtDesc(groupId).stream()
                        .filter(w -> w.getWinnerMember() != null && w.getWinnerMember().getId().equals(memberId))
                        .toList()
        );
        String name = target.getDisplayName();
        memberRepo.delete(target);
        realtimeHandler.broadcastToGroup(
                groupId,
                "MEMBER_REMOVED",
                name,
                name + " đã được trưởng nhóm mời khỏi nhóm",
                Map.of("memberId", memberId, "displayName", name)
        );
    }

    private GroupMember requireGroupAdmin(UUID groupId, UUID actorUserId) {
        if (actorUserId == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Yêu cầu đăng nhập");
        }
        GroupMember actorMember = memberRepo.findByGroupIdAndUserId(groupId, actorUserId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.FORBIDDEN, "Chỉ trưởng nhóm mới có quyền thực hiện thao tác này"));
        if (actorMember.getRole() != GroupMember.Role.ADMIN) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Chỉ trưởng nhóm mới có quyền thực hiện thao tác này");
        }
        return actorMember;
    }

    private GroupMemberResponse toMemberResponse(GroupMember m) {
        User u = m.getUser();
        MemberUserSummary summary = u == null ? null : new MemberUserSummary(
                u.getId(),
                u.getName(),
                u.getEmail(),
                u.getAvatarUrl()
        );
        return new GroupMemberResponse(m.getId(), m.getDisplayName(), m.getRole(), summary);
    }

    @GetMapping("/{groupId}/simplified-debts")
    @Transactional(readOnly = true)
    public List<SimplifiedDebtResponse> getSimplifiedDebts(@PathVariable UUID groupId) {
        ExpenseGroup group = groupRepo.findById(groupId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Group not found"));

        List<GroupMember> members = memberRepo.findByGroupId(groupId);
        Map<UUID, GroupMember> memberMap = new HashMap<>();
        Map<UUID, BigDecimal> netBalances = new HashMap<>();
        for (GroupMember m : members) {
            memberMap.put(m.getId(), m);
            netBalances.put(m.getId(), BigDecimal.ZERO);
        }

        for (Expense exp : expenseRepo.findByGroupIdOrderByCreatedAtDesc(groupId)) {
            netBalances.merge(exp.getPaidByMember().getId(), exp.getTotalAmount(), BigDecimal::add);
        }
        for (ExpenseSplit split : splitRepo.findByExpenseGroupId(groupId)) {
            netBalances.merge(split.getMember().getId(), split.getAmount().negate(), BigDecimal::add);
        }
        for (Settlement s : settlementRepo.findByGroupIdOrderByCreatedAtDesc(groupId)) {
            if (s.getStatus() == Settlement.Status.CONFIRMED) {
                netBalances.merge(s.getFromMember().getId(), s.getAmount(), BigDecimal::add);
                netBalances.merge(s.getToMember().getId(), s.getAmount().negate(), BigDecimal::add);
            }
        }

        return debtService.simplify(netBalances).stream().map(t -> {
            GroupMember from = memberMap.get(t.fromMemberId());
            GroupMember to = memberMap.get(t.toMemberId());
            User toUser = to != null ? to.getUser() : null;
            String qrPayload = null;
            if (toUser != null && toUser.getBankBin() != null && toUser.getBankAccountNo() != null) {
                qrPayload = vietQrService.generatePayload(
                        toUser.getBankBin(),
                        toUser.getBankAccountNo(),
                        t.amount(),
                        "SplitMate " + group.getName()
                );
            }
            return new SimplifiedDebtResponse(
                    t.fromMemberId(),
                    from != null ? from.getDisplayName() : "Unknown",
                    t.toMemberId(),
                    to != null ? to.getDisplayName() : "Unknown",
                    t.amount(),
                    toUser != null ? toUser.getBankShortName() : null,
                    toUser != null ? toUser.getBankAccountNo() : null,
                    qrPayload
            );
        }).toList();
    }
}
