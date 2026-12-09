package com.splitmate.backend.service;

import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.*;

/**
 * Computes exact VND (integer BigDecimal) member splits for EQUAL, PERCENT, SHARE, and ITEMIZED bills,
 * ensuring the sum of all splits always equals the exact totalAmount.
 */
@Service
public class ExpenseCalculationService {

    public record ItemInput(String name, BigDecimal price, List<UUID> sharedByMemberIds) {}

    public Map<UUID, BigDecimal> splitEqual(BigDecimal totalAmount, List<UUID> memberIds) {
        if (memberIds == null || memberIds.isEmpty()) {
            throw new IllegalArgumentException("At least one member is required");
        }
        BigDecimal total = totalAmount.setScale(0, RoundingMode.HALF_UP);
        BigDecimal count = BigDecimal.valueOf(memberIds.size());
        BigDecimal base = total.divide(count, 0, RoundingMode.DOWN);
        BigDecimal remainder = total.subtract(base.multiply(count));

        Map<UUID, BigDecimal> result = new LinkedHashMap<>();
        for (int i = 0; i < memberIds.size(); i++) {
            BigDecimal share = i == 0 ? base.add(remainder) : base;
            result.put(memberIds.get(i), share);
        }
        return result;
    }

    public Map<UUID, BigDecimal> splitByShares(BigDecimal totalAmount, Map<UUID, BigDecimal> weights) {
        if (weights == null || weights.isEmpty()) {
            throw new IllegalArgumentException("At least one member weight is required");
        }
        BigDecimal totalWeight = weights.values().stream()
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        if (totalWeight.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Total weight must be positive");
        }
        return distributeProportionally(totalAmount.setScale(0, RoundingMode.HALF_UP), weights, totalWeight);
    }

    public Map<UUID, BigDecimal> splitByPercent(BigDecimal totalAmount, Map<UUID, BigDecimal> percents) {
        BigDecimal sum = percents.values().stream().reduce(BigDecimal.ZERO, BigDecimal::add);
        if (sum.compareTo(new BigDecimal("100")) != 0) {
            throw new IllegalArgumentException("Percentages must sum to 100");
        }
        return distributeProportionally(totalAmount.setScale(0, RoundingMode.HALF_UP), percents, new BigDecimal("100"));
    }

    /**
     * Splits itemized bills: each item is divided equally among its ticked members,
     * and net extra (VAT + service fee - discount) is distributed proportionally to each member's food subtotal.
     */
    public Map<UUID, BigDecimal> splitItemized(BigDecimal grandTotal, List<ItemInput> items) {
        if (items == null || items.isEmpty()) {
            throw new IllegalArgumentException("At least one item is required");
        }

        Map<UUID, BigDecimal> memberSubtotals = new LinkedHashMap<>();
        BigDecimal itemsSubtotal = BigDecimal.ZERO;

        for (ItemInput item : items) {
            if (item.sharedByMemberIds() == null || item.sharedByMemberIds().isEmpty()) {
                throw new IllegalArgumentException("Item '" + item.name() + "' has no members selected");
            }
            itemsSubtotal = itemsSubtotal.add(item.price());
            Map<UUID, BigDecimal> itemSplit = splitEqual(item.price(), item.sharedByMemberIds());
            itemSplit.forEach((memberId, amt) -> memberSubtotals.merge(memberId, amt, BigDecimal::add));
        }

        if (itemsSubtotal.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Items subtotal must be positive");
        }

        BigDecimal targetTotal = grandTotal.setScale(0, RoundingMode.HALF_UP);
        return distributeProportionally(targetTotal, memberSubtotals, itemsSubtotal);
    }

    private Map<UUID, BigDecimal> distributeProportionally(
            BigDecimal targetTotal,
            Map<UUID, BigDecimal> weights,
            BigDecimal totalWeight
    ) {
        Map<UUID, BigDecimal> result = new LinkedHashMap<>();
        BigDecimal allocated = BigDecimal.ZERO;
        UUID firstKey = null;

        for (Map.Entry<UUID, BigDecimal> entry : weights.entrySet()) {
            if (firstKey == null) {
                firstKey = entry.getKey();
            }
            BigDecimal raw = targetTotal.multiply(entry.getValue())
                    .divide(totalWeight, 0, RoundingMode.DOWN);
            result.put(entry.getKey(), raw);
            allocated = allocated.add(raw);
        }

        BigDecimal remainder = targetTotal.subtract(allocated);
        if (firstKey != null && remainder.compareTo(BigDecimal.ZERO) != 0) {
            result.put(firstKey, result.get(firstKey).add(remainder));
        }
        return result;
    }
}
