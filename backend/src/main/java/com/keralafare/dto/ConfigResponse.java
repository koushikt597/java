package com.keralafare.dto;

public class ConfigResponse {

    private boolean mapsEnabled;
    private String googleMapsApiKey;

    public ConfigResponse(boolean mapsEnabled, String googleMapsApiKey) {
        this.mapsEnabled = mapsEnabled;
        this.googleMapsApiKey = googleMapsApiKey;
    }

    public boolean isMapsEnabled() {
        return mapsEnabled;
    }

    public String getGoogleMapsApiKey() {
        return googleMapsApiKey;
    }
}
