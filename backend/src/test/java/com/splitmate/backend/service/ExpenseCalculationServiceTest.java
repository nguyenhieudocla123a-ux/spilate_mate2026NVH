package com.splitmate.backend.service;

import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

class ExpenseCalculationServiceTest {

    private final ExpenseCalculationService service = new ExpenseCalculationService();

    @Test
    void splitEqualHandlesOddAmountsWithoutLosingDong() {
        UUID a = UUID.randomUUID();
        UUID b = UUID.randomUUID();
        UUID c = UUID.randomUUID();

        Map<UUID, BigDecimal> splits = service.splitEqual(new BigDecimal("100000"), List.of(a, b, c));

        assertEquals(new BigDecimal("33334"), splits.get(a));
        assertEquals(new BigDecimal("33333"), splits.get(b));
        assertEquals(new BigDecimal("33333"), splits.get(c));
        BigDecimal total = splits.values().stream().reduce(BigDecimal.ZERO, BigDecimal::add);
        assertEquals(new BigDecimal("100000"), total);
    }

    @Test
    void splitBySharesDistributesProportionally() {
        UUID beerDrinker = UUID.randomUUID();
        UUID sodaDrinker = UUID.randomUUID();

        Map<UUID, BigDecimal> splits = service.splitByShares(
                new BigDecimal("300000"),
                Map.of(beerDrinker, new BigDecimal("2"), sodaDrinker, new BigDecimal("1"))
        );

        assertEquals(new BigDecimal("200000"), splits.get(beerDrinker));
        assertEquals(new BigDecimal("100000"), splits.get(sodaDrinker));
    }

    @Test
    void splitItemizedDistributesVatAndDiscountProportionally() {
        UUID an = UUID.randomUUID();
        UUID binh = UUID.randomUUID();
        UUID cuong = UUID.randomUUID();

        // Hotpot 300k shared by all 3 (100k each)
        // Seafood 150k by An
        // Veggies 50k by Binh
        // Subtotal = 500k; Grand Total = 550k (+50k net VAT/fee-discount)
        // Expected: An 275k (50%), Binh 165k (30%), Cuong 110k (20%)
        List<ExpenseCalculationService.ItemInput> items = List.of(
                new ExpenseCalculationService.ItemInput("Lẩu Thái", new BigDecimal("300000"), List.of(an, binh, cuong)),
                new ExpenseCalculationService.ItemInput("Hải sản", new BigDecimal("150000"), List.of(an)),
                new ExpenseCalculationService.ItemInput("Rau", new BigDecimal("50000"), List.of(binh))
        );

        Map<UUID, BigDecimal> splits = service.splitItemized(new BigDecimal("550000"), items);

        assertEquals(new BigDecimal("275000"), splits.get(an));
        assertEquals(new BigDecimal("165000"), splits.get(binh));
        assertEquals(new BigDecimal("110000"), splits.get(cuong));
    }
}
