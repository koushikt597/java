package com.keralafare.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

public class FareRequest {

    @NotNull(message = "Distance is required.")
    @Positive(message = "Distance must be greater than 0 km.")
    private Double distance;

    @NotBlank(message = "Transport mode is required.")
    private String transportMode;

    public FareRequest() {
    }

    public FareRequest(Double distance, String transportMode) {
        this.distance = distance;
        this.transportMode = transportMode;
    }

    public Double getDistance() {
        return distance;
    }

    public void setDistance(Double distance) {
        this.distance = distance;
    }

    public String getTransportMode() {
        return transportMode;
    }

    public void setTransportMode(String transportMode) {
        this.transportMode = transportMode;
    }
}
