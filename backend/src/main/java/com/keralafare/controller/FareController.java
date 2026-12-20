package com.keralafare.controller;

import com.keralafare.dto.ConfigResponse;
import com.keralafare.dto.FareRequest;
import com.keralafare.dto.FareResponse;
import com.keralafare.service.FareCalculationService;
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

    @Value("${google.maps.api-key:}")
    private String googleMapsApiKey;

    public FareController(FareCalculationService fareCalculationService) {
        this.fareCalculationService = fareCalculationService;
    }

    /**
     * Exposes frontend configuration for the browser-restricted Google Maps JS API key.
     * Returns mapsEnabled=false when no environment variable is configured.
     */
    @GetMapping("/config")
    public ConfigResponse getConfig() {
        String key = (googleMapsApiKey == null) ? "" : googleMapsApiKey.trim();
        boolean enabled = !key.isEmpty() && !key.equalsIgnoreCase("YOUR_BROWSER_MAPS_API_KEY");
        return new ConfigResponse(enabled, enabled ? key : "");
    }

    /**
     * Calculates transportation fare using Java runtime polymorphism.
     *
     * POST /api/fare/calculate
     * Request:  { "distance": 15, "transportMode": "Taxi" }
     * Response: { "distance": 15.0, "transportMode": "Taxi", "baseFare": 235.0, "multiplier": 1.5, "finalFare": 352.5 }
     */
    @PostMapping("/fare/calculate")
    public ResponseEntity<FareResponse> calculateFare(@Valid @RequestBody FareRequest request) {
        FareResponse response = fareCalculationService.calculate(
                request.getDistance(),
                request.getTransportMode()
        );
        return ResponseEntity.ok(response);
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<Map<String, String>> handleIllegalArgument(IllegalArgumentException ex) {
        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .body(Map.of("error", ex.getMessage()));
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<Map<String, String>> handleValidationError(MethodArgumentNotValidException ex) {
        String message = ex.getBindingResult().getFieldErrors().stream()
                .map(err -> err.getDefaultMessage())
                .findFirst()
                .orElse("Invalid request parameters.");
        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .body(Map.of("error", message));
    }
}
