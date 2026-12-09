package com.splitmate.backend.controller;

import com.splitmate.backend.entity.*;
import com.splitmate.backend.repository.*;
import com.splitmate.backend.service.ExpenseCalculationService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.util.*;

@RestController
@RequestMapping("/api/groups/{groupId}/expenses")
public class ExpenseController {

    private final ExpenseGroupRepository groupRepo;
    private final GroupMemberRepository memberRepo;
    private final ExpenseRepository expenseRepo;
    private final ExpenseSplitRepository splitRepo;
    private final ActivityLogRepository activityRepo;
    private final ExpenseCalculationService calcService;

    public ExpenseController(
            ExpenseGroupRepository groupRepo,
            GroupMemberRepository memberRepo,
            ExpenseRepository expenseRepo,
            ExpenseSplitRepository splitRepo,
            ActivityLogRepository activityRepo,
            ExpenseCalculationService calcService
    ) {
        this.groupRepo = groupRepo;
        this.memberRepo = memberRepo;
        this.expenseRepo = expenseRepo;
        this.splitRepo = splitRepo;
        this.activityRepo = activityRepo;
        this.calcService = calcService;
    }

    public record SplitShareInput(@NotNull UUID memberId, @NotNull BigDecimal value) {}

    public record CreateExpenseRequest(
            @NotBlank String title,
            @NotNull UUID paidByMemberId,
            @NotNull BigDecimal totalAmount,
            @NotNull Expense.SplitType splitType,
            String receiptUrl,
            List<UUID> participantMemberIds,
            List<SplitShareInput> splits,
            List<ExpenseCalculationService.ItemInput> items
    ) {}

    @GetMapping
    public List<Expense> listExpenses(@PathVariable UUID groupId) {
        return expenseRepo.findByGroupIdOrderByCreatedAtDesc(groupId);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public Expense createExpense(@PathVariable UUID groupId, @Valid @RequestBody CreateExpenseRequest req) {
        ExpenseGroup group = groupRepo.findById(groupId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Group not found"));
        GroupMember payer = memberRepo.findById(req.paidByMemberId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Payer member not found"));

        Map<UUID, BigDecimal> computedSplits = computeSplits(req);

        Expense expense = new Expense();
        expense.setGroup(group);
        expense.setPaidByMember(payer);
        expense.setTitle(req.title());
        expense.setTotalAmount(req.totalAmount());
        expense.setSplitType(req.splitType());
        expense.setReceiptUrl(req.receiptUrl());
        Expense saved = expenseRepo.save(expense);

        for (Map.Entry<UUID, BigDecimal> entry : computedSplits.entrySet()) {
            GroupMember member = memberRepo.findById(entry.getKey())
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Member not found"));
            ExpenseSplit split = new ExpenseSplit();
            split.setExpense(saved);
            split.setMember(member);
            split.setAmount(entry.getValue());
            splitRepo.save(split);
        }

        ActivityLog log = new ActivityLog();
        log.setGroup(group);
        log.setActorName(payer.getDisplayName());
        log.setAction("EXPENSE_CREATED");
        log.setDescription(payer.getDisplayName() + " đã thêm \"" + req.title() + "\" (" + req.totalAmount().toPlainString() + "đ)");
        activityRepo.save(log);

        return saved;
    }

    private Map<UUID, BigDecimal> computeSplits(CreateExpenseRequest req) {
        return switch (req.splitType()) {
            case EQUAL -> calcService.splitEqual(req.totalAmount(), req.participantMemberIds());
            case SHARE -> calcService.splitByShares(req.totalAmount(), toMap(req.splits()));
            case PERCENT -> calcService.splitByPercent(req.totalAmount(), toMap(req.splits()));
            case ITEMIZED -> calcService.splitItemized(req.totalAmount(), req.items());
            case EXACT, WHEEL -> {
                Map<UUID, BigDecimal> exact = toMap(req.splits());
                BigDecimal sum = exact.values().stream().reduce(BigDecimal.ZERO, BigDecimal::add);
                if (sum.compareTo(req.totalAmount()) != 0) {
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Split amounts must sum to totalAmount");
                }
                yield exact;
            }
        };
    }

    private Map<UUID, BigDecimal> toMap(List<SplitShareInput> inputs) {
        if (inputs == null || inputs.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "splits list is required");
        }
        Map<UUID, BigDecimal> map = new LinkedHashMap<>();
        for (SplitShareInput s : inputs) {
            map.put(s.memberId(), s.value());
        }
        return map;
    }
}
