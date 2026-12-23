package com.splitmate.backend.controller;

import com.splitmate.backend.entity.*;
import com.splitmate.backend.repository.*;
import com.splitmate.backend.service.ExpenseCalculationService;
import com.splitmate.backend.websocket.GroupRealtimeHandler;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.ObjectMapper;

import java.math.BigDecimal;
import java.time.Instant;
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
    private final GroupRealtimeHandler realtimeHandler;
    private final ObjectMapper objectMapper = new ObjectMapper();

    public ExpenseController(
            ExpenseGroupRepository groupRepo,
            GroupMemberRepository memberRepo,
            ExpenseRepository expenseRepo,
            ExpenseSplitRepository splitRepo,
            ActivityLogRepository activityRepo,
            ExpenseCalculationService calcService,
            GroupRealtimeHandler realtimeHandler
    ) {
        this.groupRepo = groupRepo;
        this.memberRepo = memberRepo;
        this.expenseRepo = expenseRepo;
        this.splitRepo = splitRepo;
        this.activityRepo = activityRepo;
        this.calcService = calcService;
        this.realtimeHandler = realtimeHandler;
    }

    public record SplitShareInput(@NotNull UUID memberId, @NotNull BigDecimal value) {}

    public record CreateExpenseRequest(
            @NotBlank String title,
            @NotNull UUID paidByMemberId,
            @NotNull BigDecimal totalAmount,
            @NotNull Expense.SplitType splitType,
            String receiptUrl,
            String location,
            String note,
            List<String> photoUrls,
            List<UUID> participantMemberIds,
            List<SplitShareInput> splits,
            List<ExpenseCalculationService.ItemInput> items
    ) {}

    public record PayerSummaryDto(UUID id, String displayName, GroupMember.Role role) {}

    public record ExpenseSummaryResponse(
            UUID id,
            String title,
            BigDecimal totalAmount,
            Expense.SplitType splitType,
            String receiptUrl,
            String location,
            String note,
            Instant createdAt,
            PayerSummaryDto paidByMember
    ) {}

    public record MemberSplitDto(UUID memberId, String memberName, BigDecimal amount) {}

    public record ExpenseDetailResponse(
            UUID id,
            String title,
            BigDecimal totalAmount,
            Expense.SplitType splitType,
            UUID paidByMemberId,
            String paidByName,
            String receiptUrl,
            String location,
            String note,
            List<String> photoUrls,
            List<MemberSplitDto> splits,
            Instant createdAt
    ) {}

    public record AddPhotosRequest(String receiptUrl, List<String> photoUrls) {}

    public record UpdateExpenseInfoRequest(String title, String location, String note) {}

    @GetMapping
    @Transactional(readOnly = true)
    public List<ExpenseSummaryResponse> listExpenses(@PathVariable UUID groupId) {
        return expenseRepo.findByGroupIdOrderByCreatedAtDesc(groupId).stream()
                .map(this::toSummaryResponse)
                .toList();
    }

    @GetMapping("/{expenseId}")
    @Transactional(readOnly = true)
    public ExpenseDetailResponse getExpenseDetail(@PathVariable UUID groupId, @PathVariable UUID expenseId) {
        Expense exp = expenseRepo.findById(expenseId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Expense not found"));
        if (!exp.getGroup().getId().equals(groupId)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Expense does not belong to group");
        }
        return toDetailResponse(exp);
    }

    @PatchMapping("/{expenseId}")
    @Transactional
    public ExpenseDetailResponse updateExpenseInfo(
            @PathVariable UUID groupId,
            @PathVariable UUID expenseId,
            @RequestBody UpdateExpenseInfoRequest req
    ) {
        Expense exp = expenseRepo.findById(expenseId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Expense not found"));
        if (!exp.getGroup().getId().equals(groupId)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Expense does not belong to group");
        }
        if (req.title() != null && !req.title().trim().isBlank()) {
            exp.setTitle(req.title().trim());
        }
        if (req.location() != null) {
            exp.setLocation(req.location().trim());
        }
        if (req.note() != null) {
            exp.setNote(req.note().trim());
        }
        ExpenseDetailResponse detail = toDetailResponse(expenseRepo.save(exp));
        realtimeHandler.broadcastToGroup(
                groupId,
                "GROUP_UPDATED",
                exp.getPaidByMember().getDisplayName(),
                "Thông tin sự kiện \"" + exp.getTitle() + "\" vừa được cập nhật",
                Map.of("expenseId", exp.getId())
        );
        return detail;
    }

    @PatchMapping("/{expenseId}/photos")
    @Transactional
    public ExpenseDetailResponse updatePhotos(
            @PathVariable UUID groupId,
            @PathVariable UUID expenseId,
            @RequestBody AddPhotosRequest req
    ) {
        Expense exp = expenseRepo.findById(expenseId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Expense not found"));
        if (!exp.getGroup().getId().equals(groupId)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Expense does not belong to group");
        }
        if (req.receiptUrl() != null) {
            exp.setReceiptUrl(req.receiptUrl());
        }
        if (req.photoUrls() != null) {
            exp.setEventPhotosJson(serializeStringList(req.photoUrls()));
        }
        ExpenseDetailResponse detail = toDetailResponse(expenseRepo.save(exp));
        realtimeHandler.broadcastToGroup(
                groupId,
                "EXPENSE_PHOTOS_UPDATED",
                exp.getPaidByMember().getDisplayName(),
                "Ảnh cuộc vui \"" + exp.getTitle() + "\" vừa được cập nhật",
                Map.of("expenseId", exp.getId())
        );
        return detail;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public ExpenseSummaryResponse createExpense(@PathVariable UUID groupId, @Valid @RequestBody CreateExpenseRequest req) {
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
        expense.setLocation(req.location());
        expense.setNote(req.note());
        if (req.photoUrls() != null && !req.photoUrls().isEmpty()) {
            expense.setEventPhotosJson(serializeStringList(req.photoUrls()));
        }
        if (req.items() != null && !req.items().isEmpty()) {
            try {
                expense.setItemsJson(objectMapper.writeValueAsString(req.items()));
            } catch (Exception ignored) {
            }
        }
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

        realtimeHandler.broadcastToGroup(
                groupId,
                "EXPENSE_CREATED",
                payer.getDisplayName(),
                payer.getDisplayName() + " vừa thêm bill \"" + req.title() + "\"",
                Map.of("expenseId", saved.getId(), "totalAmount", saved.getTotalAmount())
        );

        return toSummaryResponse(saved);
    }

    private ExpenseSummaryResponse toSummaryResponse(Expense exp) {
        GroupMember payer = exp.getPaidByMember();
        PayerSummaryDto payerDto = payer != null
                ? new PayerSummaryDto(payer.getId(), payer.getDisplayName(), payer.getRole())
                : null;
        return new ExpenseSummaryResponse(
                exp.getId(),
                exp.getTitle(),
                exp.getTotalAmount(),
                exp.getSplitType(),
                exp.getReceiptUrl(),
                exp.getLocation(),
                exp.getNote(),
                exp.getCreatedAt(),
                payerDto
        );
    }

    private ExpenseDetailResponse toDetailResponse(Expense exp) {
        List<MemberSplitDto> splits = splitRepo.findByExpenseId(exp.getId()).stream()
                .map(s -> new MemberSplitDto(
                        s.getMember().getId(),
                        s.getMember().getDisplayName(),
                        s.getAmount()
                ))
                .toList();

        return new ExpenseDetailResponse(
                exp.getId(),
                exp.getTitle(),
                exp.getTotalAmount(),
                exp.getSplitType(),
                exp.getPaidByMember().getId(),
                exp.getPaidByMember().getDisplayName(),
                exp.getReceiptUrl(),
                exp.getLocation(),
                exp.getNote(),
                deserializeStringList(exp.getEventPhotosJson()),
                splits,
                exp.getCreatedAt()
        );
    }

    private String serializeStringList(List<String> list) {
        try {
            return objectMapper.writeValueAsString(list);
        } catch (Exception e) {
            return "[]";
        }
    }

    private List<String> deserializeStringList(String json) {
        if (json == null || json.isBlank()) return List.of();
        try {
            String[] arr = objectMapper.readValue(json, String[].class);
            return Arrays.asList(arr);
        } catch (Exception e) {
            return List.of();
        }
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
