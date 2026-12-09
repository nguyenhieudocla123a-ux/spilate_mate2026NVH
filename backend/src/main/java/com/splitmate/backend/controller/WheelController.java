package com.splitmate.backend.controller;

import com.splitmate.backend.entity.ExpenseGroup;
import com.splitmate.backend.entity.GroupMember;
import com.splitmate.backend.entity.WheelSession;
import com.splitmate.backend.repository.ExpenseGroupRepository;
import com.splitmate.backend.repository.GroupMemberRepository;
import com.splitmate.backend.repository.WheelSessionRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/groups/{groupId}/wheel")
public class WheelController {

    private final ExpenseGroupRepository groupRepo;
    private final GroupMemberRepository memberRepo;
    private final WheelSessionRepository wheelRepo;

    public WheelController(
            ExpenseGroupRepository groupRepo,
            GroupMemberRepository memberRepo,
            WheelSessionRepository wheelRepo
    ) {
        this.groupRepo = groupRepo;
        this.memberRepo = memberRepo;
        this.wheelRepo = wheelRepo;
    }

    public record SaveWheelRequest(
            @NotNull UUID winnerMemberId,
            @NotNull WheelSession.Mode mode,
            BigDecimal amount
    ) {}

    @GetMapping
    public List<WheelSession> listHistory(@PathVariable UUID groupId) {
        return wheelRepo.findByGroupIdOrderByCreatedAtDesc(groupId);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public WheelSession saveSpin(@PathVariable UUID groupId, @Valid @RequestBody SaveWheelRequest req) {
        ExpenseGroup group = groupRepo.findById(groupId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Group not found"));
        GroupMember winner = memberRepo.findById(req.winnerMemberId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Winner member not found"));

        WheelSession session = new WheelSession();
        session.setGroup(group);
        session.setWinnerMember(winner);
        session.setMode(req.mode());
        session.setAmount(req.amount());
        return wheelRepo.save(session);
    }
}
