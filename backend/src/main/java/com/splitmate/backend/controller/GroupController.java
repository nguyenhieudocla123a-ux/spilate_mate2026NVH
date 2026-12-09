package com.splitmate.backend.controller;

import com.splitmate.backend.entity.*;
import com.splitmate.backend.repository.*;
import com.splitmate.backend.service.DebtSimplificationService;
import com.splitmate.backend.service.VietQrService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import org.springframework.http.HttpStatus;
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
    private final DebtSimplificationService debtService;
    private final VietQrService vietQrService;

    public GroupController(
            ExpenseGroupRepository groupRepo,
            GroupMemberRepository memberRepo,
            ExpenseRepository expenseRepo,
            ExpenseSplitRepository splitRepo,
            SettlementRepository settlementRepo,
            UserRepository userRepo,
            DebtSimplificationService debtService,
            VietQrService vietQrService
    ) {
        this.groupRepo = groupRepo;
        this.memberRepo = memberRepo;
        this.expenseRepo = expenseRepo;
        this.splitRepo = splitRepo;
        this.settlementRepo = settlementRepo;
        this.userRepo = userRepo;
        this.debtService = debtService;
        this.vietQrService = vietQrService;
    }

    public record CreateGroupRequest(@NotBlank String name, String emoji, UUID creatorUserId, String creatorName) {}
    public record AddMemberRequest(@NotBlank String displayName, UUID userId) {}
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
    public ExpenseGroup createGroup(@Valid @RequestBody CreateGroupRequest req) {
        ExpenseGroup group = new ExpenseGroup();
        group.setName(req.name());
        if (req.emoji() != null && !req.emoji().isBlank()) {
            group.setEmoji(req.emoji());
        }
        group.setInviteCode(UUID.randomUUID().toString().replace("-", "").substring(0, 8).toUpperCase());
        ExpenseGroup saved = groupRepo.save(group);

        if (req.creatorName() != null && !req.creatorName().isBlank()) {
            GroupMember admin = new GroupMember();
            admin.setGroup(saved);
            admin.setDisplayName(req.creatorName());
            admin.setRole(GroupMember.Role.ADMIN);
            if (req.creatorUserId() != null) {
                userRepo.findById(req.creatorUserId()).ifPresent(admin::setUser);
            }
            memberRepo.save(admin);
        }
        return saved;
    }

    @GetMapping("/{groupId}/members")
    public List<GroupMember> listMembers(@PathVariable UUID groupId) {
        return memberRepo.findByGroupId(groupId);
    }

    @PostMapping("/{groupId}/members")
    @ResponseStatus(HttpStatus.CREATED)
    public GroupMember addMember(@PathVariable UUID groupId, @Valid @RequestBody AddMemberRequest req) {
        ExpenseGroup group = groupRepo.findById(groupId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Group not found"));
        GroupMember member = new GroupMember();
        member.setGroup(group);
        member.setDisplayName(req.displayName());
        if (req.userId() != null) {
            userRepo.findById(req.userId()).ifPresent(member::setUser);
        }
        return memberRepo.save(member);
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
