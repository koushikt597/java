package com.keralafare.model;

import java.math.BigDecimal;
import java.math.RoundingMode;

/**
 * Abstract parent class representing a generic transport mode.
 * Child classes override calculateFare(double distance) to apply
 * their respective multipliers using runtime polymorphism.
 */
public abstract class Transport {

    private final String modeName;
    private final double multiplier;

    protected Transport(String modeName, double multiplier) {
        this.modeName = modeName;
        this.multiplier = multiplier;
    }

    public String getModeName() {
        return modeName;
    }

    public double getMultiplier() {
        return multiplier;
    }

    /**
     * Reusable progressive distance slab calculation for base fare:
     * - First 1 km: ₹30 (flat minimum)
     * - Next 4 km (1–5 km): ₹20/km
     * - Next 5 km (5–10 km): ₹15/km
     * - Above 10 km: ₹10/km
     */
    public double calculateBaseFare(double distance) {
        if (distance <= 0) {
            throw new IllegalArgumentException("Distance must be greater than 0 km.");
        }

        double baseFare = 0.0;

        // Slab 1: First kilometre (₹30 flat)
        baseFare += 30.0;

        // Slab 2: Next 4 kilometres (1 to 5 km) at ₹20/km
        if (distance > 1.0) {
            double slab2Km = Math.min(distance - 1.0, 4.0);
            baseFare += slab2Km * 20.0;
        }

        // Slab 3: Next 5 kilometres (5 to 10 km) at ₹15/km
        if (distance > 5.0) {
            double slab3Km = Math.min(distance - 5.0, 5.0);
            baseFare += slab3Km * 15.0;
        }

        // Slab 4: Above 10 kilometres at ₹10/km
        if (distance > 10.0) {
            double slab4Km = distance - 10.0;
            baseFare += slab4Km * 10.0;
        }

        return roundToTwoDecimals(baseFare);
    }

    /**
     * Utility method to round currency values to two decimal places.
     */
    protected double roundToTwoDecimals(double value) {
        return BigDecimal.valueOf(value)
                .setScale(2, RoundingMode.HALF_UP)
                .doubleValue();
    }

    /**
     * Abstract method overridden by each transport subclass.
     */
    public abstract double calculateFare(double distance);
}
