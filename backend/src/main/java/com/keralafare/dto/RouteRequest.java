package com.keralafare.dto;

import jakarta.validation.constraints.NotNull;

public class RouteRequest {

    @NotNull(message = "Origin latitude is required.")
    private Double originLat;

    @NotNull(message = "Origin longitude is required.")
    private Double originLng;

    @NotNull(message = "Destination latitude is required.")
    private Double destLat;

    @NotNull(message = "Destination longitude is required.")
    private Double destLng;

    public RouteRequest() {
    }

    public Double getOriginLat() {
        return originLat;
    }

    public void setOriginLat(Double originLat) {
        this.originLat = originLat;
    }

    public Double getOriginLng() {
        return originLng;
    }

    public void setOriginLng(Double originLng) {
        this.originLng = originLng;
    }

    public Double getDestLat() {
        return destLat;
    }

    public void setDestLat(Double destLat) {
        this.destLat = destLat;
    }

    public Double getDestLng() {
        return destLng;
    }

    public void setDestLng(Double destLng) {
        this.destLng = destLng;
    }
}
