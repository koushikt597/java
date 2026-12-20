package com.keralafare.service;

import com.keralafare.dto.FareResponse;
import com.keralafare.dto.FareResponse.BreakdownItem;
import com.keralafare.model.AutoRickshaw;
import com.keralafare.model.Bus;
import com.keralafare.model.Taxi;
import com.keralafare.model.Transport;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.List;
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

        double roundedDistance = roundTwo(distance);
        double baseFare = transport.calculateBaseFare(roundedDistance);
        double finalFare = transport.calculateFare(roundedDistance);
        List<BreakdownItem> breakdown = buildBreakdown(roundedDistance);

        return new FareResponse(
                roundedDistance,
                transport.getModeName(),
                baseFare,
                transport.getMultiplier(),
                finalFare,
                breakdown
        );
    }

    private List<BreakdownItem> buildBreakdown(double distance) {
        List<BreakdownItem> items = new ArrayList<>();

        // Slab 1: First 1 km flat ₹30
        if (distance <= 1.0) {
            items.add(new BreakdownItem(
                    String.format(Locale.US, "First %.2f km (flat minimum)", distance),
                    30.0
            ));
            return items;
        } else {
            items.add(new BreakdownItem("First 1 km (flat rate)", 30.0));
        }

        // Slab 2: Next 4 km (1–5 km) at ₹20/km
        if (distance > 1.0) {
            double km = roundTwo(Math.min(distance - 1.0, 4.0));
            double amt = roundTwo(km * 20.0);
            items.add(new BreakdownItem(
                    String.format(Locale.US, "Next %.2f km × ₹20", km),
                    amt
            ));
        }

        // Slab 3: Next 5 km (5–10 km) at ₹15/km
        if (distance > 5.0) {
            double km = roundTwo(Math.min(distance - 5.0, 5.0));
            double amt = roundTwo(km * 15.0);
            items.add(new BreakdownItem(
                    String.format(Locale.US, "Next %.2f km × ₹15", km),
                    amt
            ));
        }

        // Slab 4: Above 10 km at ₹10/km
        if (distance > 10.0) {
            double km = roundTwo(distance - 10.0);
            double amt = roundTwo(km * 10.0);
            items.add(new BreakdownItem(
                    String.format(Locale.US, "Above 10 km (%.2f km × ₹10)", km),
                    amt
            ));
        }

        return items;
    }

    private double roundTwo(double value) {
        return BigDecimal.valueOf(value)
                .setScale(2, RoundingMode.HALF_UP)
                .doubleValue();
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
