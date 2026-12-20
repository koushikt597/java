package com.keralafare.service;

import com.keralafare.dto.FareResponse;
import com.keralafare.model.AutoRickshaw;
import com.keralafare.model.Bus;
import com.keralafare.model.Taxi;
import com.keralafare.model.Transport;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Locale;

/**
 * Service that demonstrates runtime polymorphism:
 * A parent Transport reference holds the selected child object,
 * and calculateFare() is resolved dynamically at runtime.
 */
@Service
public class FareCalculationService {

    public FareResponse calculate(double distance, String modeInput) {
        if (distance <= 0) {
            throw new IllegalArgumentException("Distance must be greater than 0 km.");
        }

        // Runtime polymorphism: parent reference assigned a child instance
        Transport transport = createTransport(modeInput);

        double roundedDistance = BigDecimal.valueOf(distance)
                .setScale(2, RoundingMode.HALF_UP)
                .doubleValue();

        double baseFare = transport.calculateBaseFare(roundedDistance);
        double finalFare = transport.calculateFare(roundedDistance);

        return new FareResponse(
                roundedDistance,
                transport.getModeName(),
                baseFare,
                transport.getMultiplier(),
                finalFare
        );
    }

    private Transport createTransport(String modeInput) {
        if (modeInput == null || modeInput.isBlank()) {
            throw new IllegalArgumentException("Transport mode is required.");
        }

        String normalized = modeInput.trim().toLowerCase(Locale.ROOT);

        return switch (normalized) {
            case "bus" -> new Bus();
            case "auto", "auto rickshaw", "autorickshaw", "auto_rickshaw" -> new AutoRickshaw();
            case "taxi" -> new Taxi();
            default -> throw new IllegalArgumentException(
                    "Invalid transport mode: '" + modeInput + "'. Allowed values: Bus, Auto Rickshaw, Taxi."
            );
        };
    }
}
