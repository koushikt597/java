package com.keralafare.model;

/**
 * Taxi transport mode (1.5x multiplier).
 */
public class Taxi extends Transport {

    public Taxi() {
        super("Taxi", 1.5);
    }

    @Override
    public double calculateFare(double distance) {
        double baseFare = calculateBaseFare(distance);
        return roundToTwoDecimals(baseFare * getMultiplier());
    }
}
