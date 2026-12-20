package com.keralafare;

import com.keralafare.dto.FareResponse;
import com.keralafare.service.FareCalculationService;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

class FareCalculationTest {

    private final FareCalculationService service = new FareCalculationService();

    @Test
    void testBaseFareSlabsWithBus() {
        assertEquals(30.0, service.calculate(1.0, "Bus").getBaseFare());
        assertEquals(70.0, service.calculate(3.0, "Bus").getBaseFare());
        assertEquals(110.0, service.calculate(5.0, "Bus").getBaseFare());
        assertEquals(185.0, service.calculate(10.0, "Bus").getBaseFare());
        assertEquals(235.0, service.calculate(15.0, "Bus").getBaseFare());
    }

    @Test
    void testPolymorphicMultipliers() {
        FareResponse bus = service.calculate(15.0, "Bus");
        assertEquals("Bus", bus.getTransportMode());
        assertEquals(1.0, bus.getMultiplier());
        assertEquals(235.0, bus.getFinalFare());

        FareResponse auto = service.calculate(15.0, "Auto Rickshaw");
        assertEquals("Auto Rickshaw", auto.getTransportMode());
        assertEquals(1.2, auto.getMultiplier());
        assertEquals(282.0, auto.getFinalFare());

        FareResponse taxi = service.calculate(15.0, "Taxi");
        assertEquals("Taxi", taxi.getTransportMode());
        assertEquals(1.5, taxi.getMultiplier());
        assertEquals(352.5, taxi.getFinalFare());
    }

    @Test
    void testInvalidInputs() {
        assertThrows(IllegalArgumentException.class, () -> service.calculate(0, "Bus"));
        assertThrows(IllegalArgumentException.class, () -> service.calculate(-5, "Taxi"));
        assertThrows(IllegalArgumentException.class, () -> service.calculate(5, "Spaceship"));
    }
}
