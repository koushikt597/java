# Kerala Transport Fare Calculator Using Polymorphism

A college Java mini-project combining a **Java Spring Boot REST backend** (demonstrating runtime polymorphism) with a **responsive Kerala-themed frontend** integrated with the **Google Maps JavaScript API** (Places Autocomplete + actual road route distance).

## Project Structure

```text
jVava/
├── backend/
│   ├── build.gradle
│   ├── settings.gradle
│   └── src/
│       ├── main/
│       │   ├── java/com/keralafare/
│       │   │   ├── KeralaFareApplication.java
│       │   │   ├── config/WebConfig.java
│       │   │   ├── controller/FareController.java
│       │   │   ├── dto/
│       │   │   │   ├── ConfigResponse.java
│       │   │   │   ├── FareRequest.java
│       │   │   │   └── FareResponse.java
│       │   │   ├── model/
│       │   │   │   ├── Transport.java       (abstract parent class)
│       │   │   │   ├── Bus.java             (1.0x multiplier)
│       │   │   │   ├── AutoRickshaw.java    (1.2x multiplier)
│       │   │   │   └── Taxi.java            (1.5x multiplier)
│       │   │   └── service/FareCalculationService.java
│       │   └── resources/application.properties
│       └── test/java/com/keralafare/FareCalculationTest.java
├── frontend/
│   ├── index.html
│   ├── style.css
│   └── script.js
├── .env.example
├── .gitignore
└── README.md
```

## Java OOP Concept: Runtime Polymorphism

- `Transport` is an abstract parent class with:
  - Reusable progressive slab logic: `calculateBaseFare(double distance)`
  - Abstract method: `calculateFare(double distance)`
- `Bus`, `AutoRickshaw`, and `Taxi` extend `Transport` and override `calculateFare(double distance)`.
- `FareCalculationService` assigns the chosen subclass instance to a `Transport` reference and calls `transport.calculateFare(distance)` at runtime:

```java
Transport transport = createTransport(modeInput); // Bus, AutoRickshaw, or Taxi
double finalFare = transport.calculateFare(roundedDistance);
```

## Fare Calculation Rules

| Distance Slab | Rate |
| --- | ---: |
| First 1 km | ₹30 flat |
| Next 4 km (1–5 km) | ₹20/km |
| Next 5 km (5–10 km) | ₹15/km |
| Above 10 km | ₹10/km |

| Transport Mode | Multiplier |
| --- | ---: |
| Bus | 1.0x |
| Auto Rickshaw | 1.2x |
| Taxi | 1.5x |

Example base fares:
- `1 km` = ₹30.00
- `3 km` = ₹70.00
- `5 km` = ₹110.00
- `10 km` = ₹185.00
- `15 km` = ₹235.00 (`Bus`: ₹235.00, `Auto Rickshaw`: ₹282.00, `Taxi`: ₹352.50)

## REST API

### `POST /api/fare/calculate`

Request:
```json
{
  "distance": 15,
  "transportMode": "Taxi"
}
```

Response:
```json
{
  "distance": 15.0,
  "transportMode": "Taxi",
  "baseFare": 235.0,
  "multiplier": 1.5,
  "finalFare": 352.5
}
```

### `GET /api/config`
Returns `{ "mapsEnabled": true/false, "googleMapsApiKey": "..." }` based on the `GOOGLE_MAPS_API_KEY` environment variable. No secrets are hardcoded in source code.

## Where to Add Your Google Maps API Key

1. Open [Google Cloud Console](https://console.cloud.google.com/), create a project, and enable **billing**.
2. Enable these APIs:
   - **Maps JavaScript API**
   - **Places API**
   - **Directions API** (and **Geocoding API** for clicking on the map to show addresses)
3. Create a **browser-restricted API key**:
   - Restrict by **HTTP referrers**: `http://localhost:8080/*`, `http://127.0.0.1:8080/*`
   - Restrict API access to the enabled APIs above.
4. *(Optional)* If you later call the Routes web service from Java, create a separate **server-side restricted key** (`GOOGLE_ROUTES_SERVER_API_KEY`).
5. Copy `.env.example` to understand the variable names, then set the environment variable before starting the backend:

**PowerShell (Windows):**
```powershell
$env:GOOGLE_MAPS_API_KEY="YOUR_BROWSER_MAPS_API_KEY"
```

**macOS / Linux:**
```bash
export GOOGLE_MAPS_API_KEY="YOUR_BROWSER_MAPS_API_KEY"
```

> If `GOOGLE_MAPS_API_KEY` is not set, the app automatically enters a clearly labeled **Demo Mode** with sample Kerala routes so you can still test the full frontend → Java Spring Boot REST API flow immediately.

## Running the Project

### Prerequisites
- Java 21 (JDK 21)
- Gradle 8.11+ (already cached on this machine)

### 1. Run Unit Tests
From `backend/`:
```powershell
gradle test
```

### 2. Start the Spring Boot Server (serves both API and `frontend/`)
From `backend/`:
```powershell
$env:GOOGLE_MAPS_API_KEY="YOUR_KEY_HERE"   # optional; omit for Demo Mode
gradle bootRun
```

### 3. Open in Browser
Visit:
```text
http://localhost:8080
```
