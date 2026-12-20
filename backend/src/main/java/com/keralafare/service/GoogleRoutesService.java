package com.keralafare.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.keralafare.dto.RouteRequest;
import com.keralafare.dto.RouteResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.web.client.HttpStatusCodeException;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestTemplate;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Map;

/**
 * Calls the Google Routes API (v2 computeRoutes) from the Java Spring Boot backend
 * so the server-side API key is never exposed in frontend code.
 */
@Service
public class GoogleRoutesService {

    private static final Logger log = LoggerFactory.getLogger(GoogleRoutesService.class);
    private static final String ROUTES_API_URL = "https://routes.googleapis.com/directions/v2:computeRoutes";
    private static final String FIELD_MASK = "routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline";

    private final RestTemplate restTemplate = new RestTemplate();
    private final ObjectMapper objectMapper = new ObjectMapper();

    @Value("${google.routes.server-api-key:}")
    private String serverRoutesApiKey;

    @Value("${google.maps.api-key:}")
    private String fallbackMapsApiKey;

    public RouteResponse computeRoute(RouteRequest request) {
        String apiKey = resolveServerKey();
        if (apiKey.isEmpty()) {
            throw new RouteApiException(
                    "REQUEST_DENIED",
                    503,
                    "Routes API key is not configured on the backend. Set GOOGLE_ROUTES_SERVER_API_KEY or GOOGLE_MAPS_API_KEY in .env."
            );
        }

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.set("X-Goog-Api-Key", apiKey);
        headers.set("X-Goog-FieldMask", FIELD_MASK);

        Map<String, Object> body = Map.of(
                "origin", Map.of("location", Map.of("latLng", Map.of(
                        "latitude", request.getOriginLat(),
                        "longitude", request.getOriginLng()
                ))),
                "destination", Map.of("location", Map.of("latLng", Map.of(
                        "latitude", request.getDestLat(),
                        "longitude", request.getDestLng()
                ))),
                "travelMode", "DRIVE",
                "routingPreference", "TRAFFIC_UNAWARE"
        );

        try {
            ResponseEntity<String> response = restTemplate.exchange(
                    ROUTES_API_URL,
                    HttpMethod.POST,
                    new HttpEntity<>(body, headers),
                    String.class
            );

            JsonNode root = objectMapper.readTree(response.getBody());
            JsonNode routes = root.path("routes");

            if (!routes.isArray() || routes.isEmpty()) {
                throw new RouteApiException(
                        "ZERO_RESULTS",
                        404,
                        "No suitable road route was found between the selected locations."
                );
            }

            JsonNode route = routes.get(0);
            long distanceMeters = route.path("distanceMeters").asLong(-1);
            String durationRaw = route.path("duration").asText("0s");
            String encodedPolyline = route.path("polyline").path("encodedPolyline").asText("");

            if (distanceMeters <= 0 || encodedPolyline.isEmpty()) {
                throw new RouteApiException(
                        "ZERO_RESULTS",
                        404,
                        "Google Routes API returned an empty route for these coordinates."
                );
            }

            double distanceKm = BigDecimal.valueOf(distanceMeters / 1000.0)
                    .setScale(2, RoundingMode.HALF_UP)
                    .doubleValue();
            long durationSeconds = parseDurationSeconds(durationRaw);
            String durationText = formatDuration(durationSeconds);

            return new RouteResponse(distanceMeters, distanceKm, durationSeconds, durationText, encodedPolyline);
        } catch (RouteApiException ex) {
            throw ex;
        } catch (HttpStatusCodeException ex) {
            String rawBody = ex.getResponseBodyAsString();
            int statusCode = ex.getStatusCode().value();
            log.error("Google Routes API HTTP {}: {}", statusCode, rawBody);

            String googleStatus = "";
            String googleMessage = ex.getStatusText();
            try {
                JsonNode errNode = objectMapper.readTree(rawBody).path("error");
                googleStatus = errNode.path("status").asText("");
                if (!errNode.path("message").asText("").isEmpty()) {
                    googleMessage = errNode.path("message").asText();
                }
            } catch (Exception ignored) {
                // Keep defaults
            }

            if (statusCode == 403 || "PERMISSION_DENIED".equalsIgnoreCase(googleStatus)) {
                throw new RouteApiException(
                        "REQUEST_DENIED",
                        403,
                        "Google Routes API access denied: verify that Routes API is enabled in Google Cloud Console, billing is active, and your API key allows routes.googleapis.com (" + googleMessage + ")."
                );
            }
            if (statusCode == 429 || "RESOURCE_EXHAUSTED".equalsIgnoreCase(googleStatus)) {
                throw new RouteApiException(
                        "OVER_QUERY_LIMIT",
                        429,
                        "Google Routes API quota exceeded. Please try again later or check your Google Cloud quota."
                );
            }
            if (statusCode == 400 || "INVALID_ARGUMENT".equalsIgnoreCase(googleStatus)) {
                throw new RouteApiException(
                        "INVALID_ARGUMENT",
                        400,
                        "Invalid route request parameters: " + googleMessage
                );
            }

            throw new RouteApiException(
                    "REQUEST_DENIED",
                    statusCode,
                    "Google Routes API error (" + statusCode + "): " + googleMessage
            );
        } catch (ResourceAccessException ex) {
            log.error("Network error calling Google Routes API", ex);
            throw new RouteApiException(
                    "NETWORK_ERROR",
                    503,
                    "Network error while contacting Google Routes API. Check your internet connection."
            );
        } catch (Exception ex) {
            log.error("Unexpected error calling Google Routes API", ex);
            throw new RouteApiException(
                    "NETWORK_ERROR",
                    500,
                    "Unexpected error while calculating route: " + ex.getMessage()
            );
        }
    }

    private String resolveServerKey() {
        String key = serverRoutesApiKey == null ? "" : serverRoutesApiKey.trim();
        if (key.isEmpty() || key.equalsIgnoreCase("YOUR_SERVER_ROUTES_API_KEY")) {
            key = fallbackMapsApiKey == null ? "" : fallbackMapsApiKey.trim();
        }
        if (key.equalsIgnoreCase("YOUR_BROWSER_MAPS_API_KEY")) {
            return "";
        }
        return key;
    }

    private long parseDurationSeconds(String raw) {
        if (raw == null || raw.isBlank()) {
            return 0;
        }
        String cleaned = raw.trim().replace("s", "");
        try {
            return Math.round(Double.parseDouble(cleaned));
        } catch (NumberFormatException ex) {
            return 0;
        }
    }

    private String formatDuration(long totalSeconds) {
        if (totalSeconds <= 0) {
            return "N/A";
        }
        long totalMinutes = Math.max(1, Math.round(totalSeconds / 60.0));
        if (totalMinutes < 60) {
            return totalMinutes + " min";
        }
        long hours = totalMinutes / 60;
        long minutes = totalMinutes % 60;
        return minutes == 0 ? hours + " hr" : hours + " hr " + minutes + " min";
    }

    public static class RouteApiException extends RuntimeException {
        private final String errorCode;
        private final int httpStatus;

        public RouteApiException(String errorCode, int httpStatus, String message) {
            super(message);
            this.errorCode = errorCode;
            this.httpStatus = httpStatus;
        }

        public String getErrorCode() {
            return errorCode;
        }

        public int getHttpStatus() {
            return httpStatus;
        }
    }
}
