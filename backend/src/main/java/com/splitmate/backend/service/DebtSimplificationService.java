package com.splitmate.backend.service;

import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.PriorityQueue;
import java.util.UUID;

/**
 * Simplifies group debts to at most N - 1 transfers using a greedy two-heap algorithm.
 */
@Service
public class DebtSimplificationService {

    public record SimplifiedTransfer(UUID fromMemberId, UUID toMemberId, BigDecimal amount) {}

    private record MemberBalance(UUID memberId, BigDecimal amount) {}

    /**
     * Computes minimal transfers from a map of memberId -> net balance
     * (positive = owed money / creditor, negative = owes money / debtor).
     */
    public List<SimplifiedTransfer> simplify(Map<UUID, BigDecimal> netBalances) {
        PriorityQueue<MemberBalance> creditors = new PriorityQueue<>(
                Comparator.comparing(MemberBalance::amount).reversed()
        );
        PriorityQueue<MemberBalance> debtors = new PriorityQueue<>(
                Comparator.comparing(MemberBalance::amount).reversed()
        );

        for (Map.Entry<UUID, BigDecimal> entry : netBalances.entrySet()) {
            BigDecimal bal = entry.getValue().setScale(0, RoundingMode.HALF_UP);
            if (bal.compareTo(BigDecimal.ZERO) > 0) {
                creditors.offer(new MemberBalance(entry.getKey(), bal));
            } else if (bal.compareTo(BigDecimal.ZERO) < 0) {
                debtors.offer(new MemberBalance(entry.getKey(), bal.abs()));
            }
        }

        List<SimplifiedTransfer> transfers = new ArrayList<>();

        while (!creditors.isEmpty() && !debtors.isEmpty()) {
            MemberBalance creditor = creditors.poll();
            MemberBalance debtor = debtors.poll();

            BigDecimal settled = creditor.amount().min(debtor.amount());
            if (settled.compareTo(BigDecimal.ZERO) > 0) {
                transfers.add(new SimplifiedTransfer(debtor.memberId(), creditor.memberId(), settled));
            }

            BigDecimal creditorRem = creditor.amount().subtract(settled);
            BigDecimal debtorRem = debtor.amount().subtract(settled);

            if (creditorRem.compareTo(BigDecimal.ZERO) > 0) {
                creditors.offer(new MemberBalance(creditor.memberId(), creditorRem));
            }
            if (debtorRem.compareTo(BigDecimal.ZERO) > 0) {
                debtors.offer(new MemberBalance(debtor.memberId(), debtorRem));
            }
        }

        return transfers;
    }
}
