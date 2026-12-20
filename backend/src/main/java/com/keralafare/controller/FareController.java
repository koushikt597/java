package com.keralafare.controller;

import com.keralafare.dto.ConfigResponse;
import com.keralafare.dto.FareRequest;
import com.keralafare.dto.FareResponse;
import com.keralafare.dto.RouteRequest;
import com.keralafare.dto.RouteResponse;
import com.keralafare.service.FareCalculationService;
import com.keralafare.service.GoogleRoutesService;
import com.keralafare.service.GoogleRoutesService.RouteApiException;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/api")
public class FareController {

    private final FareCalculationService fareCalculationService;
    private final GoogleRoutesService googleRoutesService;

    @Value("${google.maps.api-key:}")
    private String googleMapsApiKey;

    public FareController(FareCalculationService fareCalculationService, GoogleRoutesService googleRoutesService) {
        this.fareCalculationService = fareCalculationService;
        this.googleRoutesService = googleRoutesService;
    }

    /**
     * Exposes browser-restricted Google Maps JS API key configuration.
     */
    @GetMapping("/config")
    public ConfigResponse getConfig() {
        String key = (googleMapsApiKey == null) ? "" : googleMapsApiKey.trim();
        boolean enabled = !key.isEmpty() && !key.equalsIgnoreCase("YOUR_BROWSER_MAPS_API_KEY");
        return new ConfigResponse(enabled, enabled ? key : "");
    }

    /**
     * Computes actual road route distance, duration, and encoded polyline via Google Routes API (v2).
     *
     * POST /api/route/compute
     */
    @PostMapping("/route/compute")
    public ResponseEntity<RouteResponse> computeRoute(@Valid @RequestBody RouteRequest request) {
        RouteResponse response = googleRoutesService.computeRoute(request);
        return ResponseEntity.ok(response);
    }

    /**
     * Calculates transportation fare using Java runtime polymorphism.
     *
     * POST /api/fare/calculate
     */
    @PostMapping("/fare/calculate")
    public ResponseEntity<FareResponse> calculateFare(@Valid @RequestBody FareRequest request) {
        FareResponse response = fareCalculationService.calculate(
                request.getDistance(),
                request.getTransportMode()
        );
        return ResponseEntity.ok(response);
    }

    @ExceptionHandler(RouteApiException.class)
    public ResponseEntity<Map<String, String>> handleRouteApiError(RouteApiException ex) {
        return ResponseEntity.status(ex.getHttpStatus())
                .body(Map.of(
                        "code", ex.getErrorCode(),
                        "error", ex.getMessage()
                ));
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<Map<String, String>> handleIllegalArgument(IllegalArgumentException ex) {
        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .body(Map.of(
                        "code", "INVALID_ARGUMENT",
                        "error", ex.getMessage()
                ));
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<Map<String, String>> handleValidationError(MethodArgumentNotValidException ex) {
        String message = ex.getBindingResult().getFieldErrors().stream()
                .map(err -> err.getDefaultMessage())
                .findFirst()
                .orElse("Invalid request parameters.");
        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .body(Map.of(
                        "code", "INVALID_ARGUMENT",
                        "error", message
                ));
    }
}
