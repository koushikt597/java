package com.keralafare.dto;

import java.util.List;

public class FareResponse {

    private double distance;
    private String transportMode;
    private double baseFare;
    private double multiplier;
    private double finalFare;
    private List<BreakdownItem> breakdown;

    public FareResponse() {
    }

    public FareResponse(
            double distance,
            String transportMode,
            double baseFare,
            double multiplier,
            double finalFare,
            List<BreakdownItem> breakdown
    ) {
        this.distance = distance;
        this.transportMode = transportMode;
        this.baseFare = baseFare;
        this.multiplier = multiplier;
        this.finalFare = finalFare;
        this.breakdown = breakdown;
    }

    public double getDistance() {
        return distance;
    }

    public String getTransportMode() {
        return transportMode;
    }

    public double getBaseFare() {
        return baseFare;
    }

    public double getMultiplier() {
        return multiplier;
    }

    public double getFinalFare() {
        return finalFare;
    }

    public List<BreakdownItem> getBreakdown() {
        return breakdown;
    }

    public static class BreakdownItem {
        private String label;
        private double amount;

        public BreakdownItem() {
        }

        public BreakdownItem(String label, double amount) {
            this.label = label;
            this.amount = amount;
        }

        public String getLabel() {
            return label;
        }

        public double getAmount() {
            return amount;
        }
    }
}
