// Kerala Transport Fare Calculator — Frontend
// Connects to Java Spring Boot backend (POST /api/fare/calculate)
// Integrates Google Maps JavaScript API + Places Autocomplete + DirectionsService
// Falls back to a clearly labeled Demo Mode only when GOOGLE_MAPS_API_KEY is not configured.

const API_BASE = ""; // Same origin when served by Spring Boot (http://localhost:8080)

// Application state
const state = {
  demoMode: false,
  selectedMode: "Bus",
  routeDistanceKm: null,
  routeDurationText: "",
  routeSource: "", // "Live Google Maps" | "Demo Mode (sample)"
  hasCalculatedOnce: false,

  // Google Maps instances
  map: null,
  originMarker: null,
  destinationMarker: null,
  directionsService: null,
  directionsRenderer: null,
  geocoder: null,
  originLocation: null,
  destinationLocation: null,
  nextClickTarget: "origin"
};

// Clearly labeled sample Kerala locations & sample road distances ONLY for Demo Mode
const DEMO_LOCATIONS = [
  { id: "ernakulam", name: "Ernakulam South, Kochi", x: 150, y: 145 },
  { id: "edappally", name: "Edappally Lulu Mall, Kochi", x: 265, y: 95 },
  { id: "fortkochi", name: "Fort Kochi Beach", x: 75, y: 190 },
  { id: "aluva", name: "Aluva Metro Station", x: 390, y: 70 },
  { id: "thrissur", name: "Thrissur Swaraj Round", x: 520, y: 55 },
  { id: "alappuzha", name: "Alappuzha Boat Jetty", x: 245, y: 225 },
  { id: "trivandrum", name: "Thiruvananthapuram Central", x: 585, y: 225 }
];

// Sample road distances (km) and durations (minutes) for Demo Mode only
const DEMO_ROUTES = {
  "ernakulam-edappally": { km: 10.0, mins: 26 },
  "ernakulam-fortkochi": { km: 15.0, mins: 38 },
  "ernakulam-aluva": { km: 20.5, mins: 45 },
  "ernakulam-thrissur": { km: 74.0, mins: 115 },
  "ernakulam-alappuzha": { km: 53.0, mins: 85 },
  "ernakulam-trivandrum": { km: 206.0, mins: 295 },
  "edappally-fortkochi": { km: 19.2, mins: 48 },
  "edappally-aluva": { km: 12.0, mins: 25 },
  "edappally-thrissur": { km: 64.5, mins: 98 },
  "edappally-alappuzha": { km: 62.0, mins: 102 },
  "edappally-trivandrum": { km: 215.0, mins: 310 },
  "fortkochi-aluva": { km: 29.0, mins: 64 },
  "fortkochi-thrissur": { km: 82.0, mins: 132 },
  "fortkochi-alappuzha": { km: 54.0, mins: 90 },
  "fortkochi-trivandrum": { km: 210.0, mins: 305 },
  "aluva-thrissur": { km: 53.5, mins: 82 },
  "aluva-alappuzha": { km: 72.0, mins: 118 },
  "aluva-trivandrum": { km: 225.0, mins: 325 },
  "thrissur-alappuzha": { km: 126.0, mins: 185 },
  "thrissur-trivandrum": { km: 279.0, mins: 390 },
  "alappuzha-trivandrum": { km: 153.0, mins: 230 }
};

// DOM references
const modeBanner = document.getElementById("modeBanner");
const mapInstruction = document.getElementById("mapInstruction");
const googleControls = document.getElementById("googleControls");
const demoControls = document.getElementById("demoControls");
const originInput = document.getElementById("originInput");
const destinationInput = document.getElementById("destinationInput");
const originAddressEl = document.getElementById("originAddress");
const destinationAddressEl = document.getElementById("destinationAddress");
const demoOriginSelect = document.getElementById("demoOrigin");
const demoDestinationSelect = document.getElementById("demoDestination");

const mapCanvas = document.getElementById("map");
const demoMapPreview = document.getElementById("demoMapPreview");
const demoRouteLayer = document.getElementById("demoRouteLayer");
const demoMarkersLayer = document.getElementById("demoMarkersLayer");
const demoMapCaption = document.getElementById("demoMapCaption");
const routeLoading = document.getElementById("routeLoading");
const loadingText = document.getElementById("loadingText");
const routeError = document.getElementById("routeError");
const routeSummary = document.getElementById("routeSummary");
const summaryDistance = document.getElementById("summaryDistance");
const summaryDuration = document.getElementById("summaryDuration");
const summarySource = document.getElementById("summarySource");

const transportCards = document.querySelectorAll(".transport-card");
const calculateBtn = document.getElementById("calculateBtn");
const calcHint = document.getElementById("calcHint");
const fareError = document.getElementById("fareError");
const resetBtn = document.getElementById("resetBtn");

const resultCard = document.getElementById("resultCard");
const finalFareEl = document.getElementById("finalFare");
const resultModeBadgeEl = document.getElementById("resultModeBadge");
const resultSourceBadgeEl = document.getElementById("resultSourceBadge");
const resultDistanceEl = document.getElementById("resultDistance");
const resultDurationEl = document.getElementById("resultDuration");
const resultBaseFareEl = document.getElementById("resultBaseFare");
const resultMultiplierEl = document.getElementById("resultMultiplier");

// --- Utility Helpers ---

function showElement(el) {
  el.classList.remove("hidden");
}

function hideElement(el) {
  el.classList.add("hidden");
}

function showError(el, message) {
  el.textContent = message;
  showElement(el);
}

function clearError(el) {
  el.textContent = "";
  hideElement(el);
}

function setLoading(isLoading, message = "Calculating road route...") {
  loadingText.textContent = message;
  if (isLoading) {
    showElement(routeLoading);
  } else {
    hideElement(routeLoading);
  }
}

function formatDuration(minutes) {
  if (minutes < 60) {
    return `${minutes} min`;
  }
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return mins === 0 ? `${hrs} hr` : `${hrs} hr ${mins} min`;
}

function formatCurrency(value) {
  return `₹${Number(value).toFixed(2)}`;
}

function updateCalcButtonState() {
  const ready = state.routeDistanceKm !== null && state.routeDistanceKm > 0;
  calculateBtn.disabled = !ready;
  calcHint.textContent = ready
    ? `Route ready (${state.routeDistanceKm.toFixed(2)} km). Click Calculate Fare to query the Java backend.`
    : "Select both starting location and destination to enable calculation.";
}

// --- Backend Config & Initialization ---

async function initApp() {
  setupEventListeners();
  updateCalcButtonState();

  try {
    const res = await fetch(`${API_BASE}/api/config`);
    if (!res.ok) {
      throw new Error("Could not load server configuration.");
    }
    const config = await res.json();

    if (config.mapsEnabled && config.googleMapsApiKey) {
      loadGoogleMapsScript(config.googleMapsApiKey);
    } else {
      enableDemoMode(
        "Demo Mode active: GOOGLE_MAPS_API_KEY is not configured. Using clearly labeled sample Kerala routes while still calculating fares via the live Java Spring Boot backend."
      );
    }
  } catch (err) {
    enableDemoMode(
      "Demo Mode active: Could not reach /api/config. Add GOOGLE_MAPS_API_KEY to enable live Google Maps road routes. Start the Java Spring Boot backend to calculate fares."
    );
  }
}

function loadGoogleMapsScript(apiKey) {
  window.gm_authFailure = () => {
    enableDemoMode(
      "Google Maps API authentication failed (check API key, billing, and HTTP referrer restrictions). Switched to Demo Mode so you can continue testing the Java backend."
    );
  };

  const script = document.createElement("script");
  script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&libraries=places&callback=initGoogleMap`;
  script.async = true;
  script.defer = true;
  script.onerror = () => {
    enableDemoMode(
      "Failed to load Google Maps JavaScript API. Switched to Demo Mode so you can test the Java Spring Boot backend."
    );
  };
  document.head.appendChild(script);
}

// --- Live Google Maps Mode ---

window.initGoogleMap = function initGoogleMap() {
  state.demoMode = false;

  modeBanner.textContent =
    "Live Google Maps connected: Actual road distances and travel times are fetched from Google Maps Directions.";
  modeBanner.classList.add("live");
  showElement(modeBanner);

  showElement(googleControls);
  hideElement(demoControls);
  showElement(mapCanvas);
  hideElement(demoMapPreview);

  const keralaCenter = { lat: 10.1632, lng: 76.6413 };
  state.map = new google.maps.Map(mapCanvas, {
    center: keralaCenter,
    zoom: 8,
    mapTypeControl: false,
    streetViewControl: false
  });

  state.directionsService = new google.maps.DirectionsService();
  state.directionsRenderer = new google.maps.DirectionsRenderer({
    map: state.map,
    suppressMarkers: true,
    polylineOptions: {
      strokeColor: "#0f5132",
      strokeWeight: 5
    }
  });
  state.geocoder = new google.maps.Geocoder();

  // Google Places Autocomplete biased toward Kerala/India
  const keralaBounds = new google.maps.LatLngBounds(
    { lat: 8.18, lng: 74.86 },
    { lat: 12.79, lng: 77.42 }
  );
  const autoOptions = {
    bounds: keralaBounds,
    componentRestrictions: { country: "in" },
    fields: ["geometry", "formatted_address", "name"]
  };

  const originAuto = new google.maps.places.Autocomplete(originInput, autoOptions);
  const destAuto = new google.maps.places.Autocomplete(destinationInput, autoOptions);

  originAuto.addListener("place_changed", () => {
    const place = originAuto.getPlace();
    if (!place.geometry || !place.geometry.location) {
      showError(routeError, "Please select a valid starting location from the suggestions.");
      return;
    }
    const label = place.formatted_address || place.name;
    setOriginMarker(place.geometry.location, label);
  });

  destAuto.addListener("place_changed", () => {
    const place = destAuto.getPlace();
    if (!place.geometry || !place.geometry.location) {
      showError(routeError, "Please select a valid destination from the suggestions.");
      return;
    }
    const label = place.formatted_address || place.name;
    setDestinationMarker(place.geometry.location, label);
  });

  // Allow clicking on map to set markers
  state.map.addListener("click", (event) => {
    if (state.nextClickTarget === "origin") {
      setOriginMarker(event.latLng, null);
      state.nextClickTarget = "destination";
    } else {
      setDestinationMarker(event.latLng, null);
      state.nextClickTarget = "origin";
    }
  });
};

function makeMarkerIcon(color) {
  return {
    path: google.maps.SymbolPath.CIRCLE,
    fillColor: color,
    fillOpacity: 1,
    strokeColor: "#ffffff",
    strokeWeight: 2.5,
    scale: 9
  };
}

function setOriginMarker(latLng, addressLabel) {
  state.originLocation = latLng;

  if (!state.originMarker) {
    state.originMarker = new google.maps.Marker({
      position: latLng,
      map: state.map,
      title: "Starting Location",
      icon: makeMarkerIcon("#198754")
    });
  } else {
    state.originMarker.setPosition(latLng);
  }

  if (addressLabel) {
    originInput.value = addressLabel;
    originAddressEl.textContent = addressLabel;
  } else {
    reverseGeocode(latLng, originInput, originAddressEl);
  }

  calculateGoogleRouteIfReady();
}

function setDestinationMarker(latLng, addressLabel) {
  state.destinationLocation = latLng;

  if (!state.destinationMarker) {
    state.destinationMarker = new google.maps.Marker({
      position: latLng,
      map: state.map,
      title: "Destination",
      icon: makeMarkerIcon("#c92a2a")
    });
  } else {
    state.destinationMarker.setPosition(latLng);
  }

  if (addressLabel) {
    destinationInput.value = addressLabel;
    destinationAddressEl.textContent = addressLabel;
  } else {
    reverseGeocode(latLng, destinationInput, destinationAddressEl);
  }

  calculateGoogleRouteIfReady();
}

function reverseGeocode(latLng, inputEl, captionEl) {
  captionEl.textContent = "Fetching address...";
  state.geocoder.geocode({ location: latLng }, (results, status) => {
    if (status === "OK" && results && results[0]) {
      const addr = results[0].formatted_address;
      inputEl.value = addr;
      captionEl.textContent = addr;
    } else {
      const fallback = `${latLng.lat().toFixed(5)}, ${latLng.lng().toFixed(5)}`;
      inputEl.value = fallback;
      captionEl.textContent = fallback;
    }
  });
}

function calculateGoogleRouteIfReady() {
  if (!state.originLocation || !state.destinationLocation) {
    return;
  }

  clearError(routeError);
  clearError(fareError);
  setLoading(true, "Calculating actual road route via Google Maps...");

  state.directionsService.route(
    {
      origin: state.originLocation,
      destination: state.destinationLocation,
      travelMode: google.maps.TravelMode.DRIVING
    },
    (result, status) => {
      setLoading(false);

      if (status === google.maps.DirectionsStatus.OK && result.routes.length > 0) {
        state.directionsRenderer.setDirections(result);
        const leg = result.routes[0].legs[0];

        // Actual road distance in km (never straight-line)
        state.routeDistanceKm = leg.distance.value / 1000;
        state.routeDurationText = leg.duration ? leg.duration.text : "N/A";
        state.routeSource = "Live Google Maps";

        renderRouteSummary();
        updateCalcButtonState();

        // Auto-recalculate fare if user previously calculated
        if (state.hasCalculatedOnce) {
          requestFareFromBackend();
        }
      } else {
        state.directionsRenderer.setDirections({ routes: [] });
        state.routeDistanceKm = null;
        state.routeDurationText = "";
        hideElement(routeSummary);
        hideElement(resultCard);
        updateCalcButtonState();

        showError(
          routeError,
          `No drivable road route could be found between the selected locations (${status}). Please choose different points.`
        );
      }
    }
  );
}

// --- Demo Mode (clearly labeled fallback when no API key is configured) ---

function enableDemoMode(bannerMessage) {
  state.demoMode = true;

  modeBanner.textContent = bannerMessage;
  modeBanner.classList.remove("live");
  showElement(modeBanner);

  mapInstruction.textContent =
    "DEMO MODE: Select two sample Kerala locations below to preview a sample route and call the live Java Spring Boot fare API.";

  hideElement(googleControls);
  showElement(demoControls);
  hideElement(mapCanvas);
  showElement(demoMapPreview);

  populateDemoDropdowns();
  renderDemoSvg(null, null);
}

function populateDemoDropdowns() {
  if (demoOriginSelect.options.length > 1) {
    return;
  }

  DEMO_LOCATIONS.forEach((loc) => {
    const opt1 = document.createElement("option");
    opt1.value = loc.id;
    opt1.textContent = loc.name;
    demoOriginSelect.appendChild(opt1);

    const opt2 = document.createElement("option");
    opt2.value = loc.id;
    opt2.textContent = loc.name;
    demoDestinationSelect.appendChild(opt2);
  });
}

function getDemoRouteData(originId, destId) {
  const key1 = `${originId}-${destId}`;
  const key2 = `${destId}-${originId}`;
  return DEMO_ROUTES[key1] || DEMO_ROUTES[key2] || null;
}

function handleDemoSelectionChange() {
  clearError(routeError);
  clearError(fareError);

  const originId = demoOriginSelect.value;
  const destId = demoDestinationSelect.value;

  const origin = DEMO_LOCATIONS.find((l) => l.id === originId) || null;
  const dest = DEMO_LOCATIONS.find((l) => l.id === destId) || null;

  renderDemoSvg(origin, dest);

  if (!origin || !dest) {
    state.routeDistanceKm = null;
    state.routeDurationText = "";
    hideElement(routeSummary);
    hideElement(resultCard);
    updateCalcButtonState();
    demoMapCaption.textContent =
      "Demo Mode: Select two sample Kerala locations above to preview a sample road route.";
    return;
  }

  if (origin.id === dest.id) {
    state.routeDistanceKm = null;
    state.routeDurationText = "";
    hideElement(routeSummary);
    hideElement(resultCard);
    updateCalcButtonState();
    showError(routeError, "Starting location and destination must be different.");
    return;
  }

  const route = getDemoRouteData(origin.id, dest.id);
  if (!route) {
    showError(routeError, "No sample route is available for this pair.");
    return;
  }

  state.routeDistanceKm = route.km;
  state.routeDurationText = formatDuration(route.mins);
  state.routeSource = "Demo Mode (sample)";

  demoMapCaption.textContent = `DEMO MODE (Sample Data): ${origin.name} → ${dest.name} (${route.km.toFixed(1)} km, ~${state.routeDurationText}).`;

  renderRouteSummary();
  updateCalcButtonState();

  if (state.hasCalculatedOnce) {
    requestFareFromBackend();
  }
}

function renderDemoSvg(origin, dest) {
  demoRouteLayer.innerHTML = "";
  demoMarkersLayer.innerHTML = "";

  const svgNs = "http://www.w3.org/2000/svg";

  if (origin && dest && origin.id !== dest.id) {
    const midX = (origin.x + dest.x) / 2;
    const midY = Math.min(origin.y, dest.y) - 28;
    const path = document.createElementNS(svgNs, "path");
    path.setAttribute("d", `M ${origin.x} ${origin.y} Q ${midX} ${midY} ${dest.x} ${dest.y}`);
    path.setAttribute("fill", "none");
    path.setAttribute("stroke", "#0f5132");
    path.setAttribute("stroke-width", "4");
    path.setAttribute("stroke-dasharray", "8 5");
    path.setAttribute("stroke-linecap", "round");
    demoRouteLayer.appendChild(path);
  }

  DEMO_LOCATIONS.forEach((loc) => {
    const isOrigin = origin && origin.id === loc.id;
    const isDest = dest && dest.id === loc.id;

    const circle = document.createElementNS(svgNs, "circle");
    circle.setAttribute("cx", loc.x);
    circle.setAttribute("cy", loc.y);
    circle.setAttribute("r", isOrigin || isDest ? "9" : "5");
    circle.setAttribute("fill", isOrigin ? "#198754" : isDest ? "#c92a2a" : "#7ca88d");
    circle.setAttribute("stroke", "#ffffff");
    circle.setAttribute("stroke-width", "2");
    demoMarkersLayer.appendChild(circle);

    const text = document.createElementNS(svgNs, "text");
    text.setAttribute("x", loc.x);
    text.setAttribute("y", loc.y + (isOrigin || isDest ? -14 : 16));
    text.setAttribute("text-anchor", "middle");
    text.setAttribute("font-size", isOrigin || isDest ? "11.5" : "10");
    text.setAttribute("font-weight", isOrigin || isDest ? "700" : "500");
    text.setAttribute("fill", "#1b2e24");
    text.textContent = loc.name.split(",")[0];
    demoMarkersLayer.appendChild(text);
  });
}

// --- Route Summary & Fare Calculation (Java Spring Boot REST API) ---

function renderRouteSummary() {
  summaryDistance.textContent = `${state.routeDistanceKm.toFixed(2)} km`;
  summaryDuration.textContent = state.routeDurationText || "-";
  summarySource.textContent = state.routeSource;
  showElement(routeSummary);
}

// Local polymorphism fallback (used ONLY when the Spring Boot backend is not reachable, e.g. static Vercel preview)
class LocalTransport {
  constructor(modeName, multiplier) {
    this.modeName = modeName;
    this.multiplier = multiplier;
  }
  calculateBaseFare(distance) {
    let baseFare = 30.0;
    if (distance > 1.0) baseFare += Math.min(distance - 1.0, 4.0) * 20.0;
    if (distance > 5.0) baseFare += Math.min(distance - 5.0, 5.0) * 15.0;
    if (distance > 10.0) baseFare += (distance - 10.0) * 10.0;
    return Math.round((baseFare + Number.EPSILON) * 100) / 100;
  }
  calculateFare(distance) {
    const baseFare = this.calculateBaseFare(distance);
    return Math.round((baseFare * this.multiplier + Number.EPSILON) * 100) / 100;
  }
}

class LocalBus extends LocalTransport {
  constructor() { super("Bus", 1.0); }
}

class LocalAutoRickshaw extends LocalTransport {
  constructor() { super("Auto Rickshaw", 1.2); }
}

class LocalTaxi extends LocalTransport {
  constructor() { super("Taxi", 1.5); }
}

function calculateLocallyFallback(distance, mode) {
  let transport;
  const normalized = (mode || "").trim().toLowerCase();
  if (normalized === "bus") transport = new LocalBus();
  else if (normalized.includes("auto")) transport = new LocalAutoRickshaw();
  else if (normalized === "taxi") transport = new LocalTaxi();
  else throw new Error("Invalid transport mode.");

  const roundedDistance = Math.round((distance + Number.EPSILON) * 100) / 100;
  return {
    distance: roundedDistance,
    transportMode: transport.modeName,
    baseFare: transport.calculateBaseFare(roundedDistance),
    multiplier: transport.multiplier,
    finalFare: transport.calculateFare(roundedDistance)
  };
}

async function requestFareFromBackend() {
  clearError(fareError);

  if (state.routeDistanceKm === null || state.routeDistanceKm <= 0) {
    showError(fareError, "Please select both a starting location and destination first.");
    return;
  }

  calculateBtn.disabled = true;
  const originalText = calculateBtn.textContent;
  calculateBtn.textContent = "Calculating...";

  try {
    const response = await fetch(`${API_BASE}/api/fare/calculate`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        distance: Number(state.routeDistanceKm.toFixed(2)),
        transportMode: state.selectedMode
      })
    });

    if (response.status === 404 || response.status === 405) {
      throw new Error("BACKEND_UNAVAILABLE");
    }

    const contentType = response.headers.get("content-type") || "";
    if (!contentType.includes("application/json")) {
      throw new Error("BACKEND_UNAVAILABLE");
    }

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || "Fare calculation failed.");
    }

    state.hasCalculatedOnce = true;
    renderFareResult(data, false);
  } catch (err) {
    if (err.message === "BACKEND_UNAVAILABLE" || err instanceof TypeError) {
      // Static hosting (e.g. Vercel without a deployed Java Spring Boot server)
      const fallbackData = calculateLocallyFallback(state.routeDistanceKm, state.selectedMode);
      state.hasCalculatedOnce = true;
      renderFareResult(fallbackData, true);
    } else {
      showError(
        fareError,
        `Could not calculate fare (${err.message}).`
      );
    }
  } finally {
    calculateBtn.textContent = originalText;
    updateCalcButtonState();
  }
}

function renderFareResult(data, usedLocalFallback = false) {
  finalFareEl.textContent = formatCurrency(data.finalFare);
  resultModeBadgeEl.textContent = data.transportMode;

  if (usedLocalFallback) {
    resultSourceBadgeEl.textContent = `${state.routeSource} · Local Calc`;
    resultSourceBadgeEl.className = "badge badge-demo";
  } else {
    resultSourceBadgeEl.textContent = state.routeSource;
    resultSourceBadgeEl.className = state.demoMode ? "badge badge-demo" : "badge badge-light";
  }

  resultDistanceEl.textContent = `${Number(data.distance).toFixed(2)} km`;
  resultDurationEl.textContent = state.routeDurationText || "-";
  resultBaseFareEl.textContent = formatCurrency(data.baseFare);
  resultMultiplierEl.textContent = `${Number(data.multiplier).toFixed(1)}x`;

  showElement(resultCard);
}

// --- Event Listeners ---

function setupEventListeners() {
  transportCards.forEach((card) => {
    card.addEventListener("click", () => {
      transportCards.forEach((c) => {
        c.classList.remove("selected");
        c.setAttribute("aria-checked", "false");
      });
      card.classList.add("selected");
      card.setAttribute("aria-checked", "true");
      state.selectedMode = card.dataset.mode;

      // Auto-recalculate when transport mode changes after a valid route is selected
      if (state.routeDistanceKm !== null && state.routeDistanceKm > 0) {
        requestFareFromBackend();
      }
    });
  });

  calculateBtn.addEventListener("click", () => {
    requestFareFromBackend();
  });

  demoOriginSelect.addEventListener("change", handleDemoSelectionChange);
  demoDestinationSelect.addEventListener("change", handleDemoSelectionChange);

  resetBtn.addEventListener("click", () => {
    state.routeDistanceKm = null;
    state.routeDurationText = "";
    state.hasCalculatedOnce = false;
    state.nextClickTarget = "origin";

    clearError(routeError);
    clearError(fareError);
    hideElement(routeSummary);
    hideElement(resultCard);

    if (state.demoMode) {
      demoOriginSelect.value = "";
      demoDestinationSelect.value = "";
      renderDemoSvg(null, null);
      demoMapCaption.textContent =
        "Demo Mode: Select two sample Kerala locations above to preview a sample road route.";
    } else {
      originInput.value = "";
      destinationInput.value = "";
      originAddressEl.textContent = "Not selected";
      destinationAddressEl.textContent = "Not selected";
      state.originLocation = null;
      state.destinationLocation = null;

      if (state.originMarker) {
        state.originMarker.setMap(null);
        state.originMarker = null;
      }
      if (state.destinationMarker) {
        state.destinationMarker.setMap(null);
        state.destinationMarker = null;
      }
      if (state.directionsRenderer) {
        state.directionsRenderer.setDirections({ routes: [] });
      }
    }

    updateCalcButtonState();
  });
}

document.addEventListener("DOMContentLoaded", initApp);
