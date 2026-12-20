package com.keralafare.model;

/**
 * Auto Rickshaw transport mode (1.2x multiplier).
 */
public class AutoRickshaw extends Transport {

    public AutoRickshaw() {
        super("Auto Rickshaw", 1.2);
    }

    @Override
    public double calculateFare(double distance) {
        double baseFare = calculateBaseFare(distance);
        return roundToTwoDecimals(baseFare * getMultiplier());
    }
}
