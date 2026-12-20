package com.keralafare.dto;

public class FareResponse {

    private double distance;
    private String transportMode;
    private double baseFare;
    private double multiplier;
    private double finalFare;

    public FareResponse() {
    }

    public FareResponse(double distance, String transportMode, double baseFare, double multiplier, double finalFare) {
        this.distance = distance;
        this.transportMode = transportMode;
        this.baseFare = baseFare;
        this.multiplier = multiplier;
        this.finalFare = finalFare;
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
}
