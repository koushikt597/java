package com.keralafare.model;

/**
 * Bus transport mode (1.0x multiplier).
 */
public class Bus extends Transport {

    public Bus() {
        super("Bus", 1.0);
    }

    @Override
    public double calculateFare(double distance) {
        double baseFare = calculateBaseFare(distance);
        return roundToTwoDecimals(baseFare * getMultiplier());
    }
}
