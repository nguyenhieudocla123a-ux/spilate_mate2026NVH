package com.splitmate.backend.service;

import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

class DebtSimplificationServiceTest {

    private final DebtSimplificationService service = new DebtSimplificationService();

    @Test
    void simplifiesMultiPersonCircularDebtsToMinimalTransfers() {
        UUID an = UUID.randomUUID();
        UUID binh = UUID.randomUUID();
        UUID cuong = UUID.randomUUID();
        UUID dung = UUID.randomUUID();

        // Sum = +350k - 150k - 200k + 0 = 0
        Map<UUID, BigDecimal> balances = Map.of(
                an, new BigDecimal("350000"),
                binh, new BigDecimal("-150000"),
                cuong, new BigDecimal("-200000"),
                dung, BigDecimal.ZERO
        );

        List<DebtSimplificationService.SimplifiedTransfer> transfers = service.simplify(balances);

        assertEquals(2, transfers.size());
        BigDecimal totalTransferred = transfers.stream()
                .map(DebtSimplificationService.SimplifiedTransfer::amount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        assertEquals(new BigDecimal("350000"), totalTransferred);
        assertTrue(transfers.stream().allMatch(t -> t.toMemberId().equals(an)));
    }

    @Test
    void returnsEmptyListWhenAllBalancesAreZero() {
        UUID a = UUID.randomUUID();
        UUID b = UUID.randomUUID();
        List<DebtSimplificationService.SimplifiedTransfer> transfers = service.simplify(Map.of(
                a, BigDecimal.ZERO,
                b, BigDecimal.ZERO
        ));
        assertTrue(transfers.isEmpty());
    }
}
