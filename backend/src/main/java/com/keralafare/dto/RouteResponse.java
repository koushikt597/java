package com.keralafare.dto;

public class RouteResponse {

    private long distanceMeters;
    private double distanceKm;
    private long durationSeconds;
    private String durationText;
    private String encodedPolyline;

    public RouteResponse() {
    }

    public RouteResponse(long distanceMeters, double distanceKm, long durationSeconds, String durationText, String encodedPolyline) {
        this.distanceMeters = distanceMeters;
        this.distanceKm = distanceKm;
        this.durationSeconds = durationSeconds;
        this.durationText = durationText;
        this.encodedPolyline = encodedPolyline;
    }

    public long getDistanceMeters() {
        return distanceMeters;
    }

    public double getDistanceKm() {
        return distanceKm;
    }

    public long getDurationSeconds() {
        return durationSeconds;
    }

    public String getDurationText() {
        return durationText;
    }

    public String getEncodedPolyline() {
        return encodedPolyline;
    }
}
