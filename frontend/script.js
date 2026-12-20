// Kerala Transport Fare Calculator — Frontend
// Uses real Google Maps JavaScript API (Places Autocomplete, Nearby Search, Directions, Geocoding)
// All fare calculations are performed exclusively by the Java Spring Boot backend (POST /api/fare/calculate).

const API_BASE = window.location.protocol === "file:" ? "http://localhost:8080" : "";

const KERALA_CENTER = { lat: 10.1632, lng: 76.6413 };
const KERALA_BOUNDS_LITERAL = {
  south: 8.18,
  west: 74.86,
  north: 12.79,
  east: 77.42
};

const state = {
  mapsReady: false,
  apiKey: "",
  selectedMode: "Bus",
  mapClickTarget: "origin", // "origin" | "destination"

  // Google Maps services
  map: null,
  directionsService: null,
  directionsRenderer: null,
  geocoder: null,
  autocompleteService: null,
  placesService: null,

  // Markers & locations
  userLatLng: null,
  userMarker: null,
  userAddress: "",
  geoStatus: "idle", // "idle" | "loading" | "granted" | "denied" | "error"
  nearbyPlaces: [],
  nearbyLoaded: false,

  originLatLng: null,
  originLabel: "",
  originMarker: null,

  destLatLng: null,
  destLabel: "",
  destMarker: null,

  // Active road route (never straight-line)
  routeDistanceKm: null,
  routeDurationText: "",
  hasCalculatedOnce: false,

  // Debounce timers
  originSearchTimer: null,
  destSearchTimer: null
};

// DOM References
const statusPill = document.getElementById("statusPill");
const statusText = document.getElementById("statusText");

const targetOriginBtn = document.getElementById("targetOriginBtn");
const targetDestBtn = document.getElementById("targetDestBtn");

const originInput = document.getElementById("originInput");
const destInput = document.getElementById("destinationInput");
const originDropdown = document.getElementById("originDropdown");
const destDropdown = document.getElementById("destDropdown");
const clearOriginBtn = document.getElementById("clearOriginBtn");
const clearDestBtn = document.getElementById("clearDestBtn");
const swapBtn = document.getElementById("swapBtn");

const locationNotice = document.getElementById("locationNotice");
const routeError = document.getElementById("routeError");
const fareError = document.getElementById("fareError");

const transportCards = document.querySelectorAll(".transport-card");
const calculateBtn = document.getElementById("calculateBtn");

const resultCard = document.getElementById("resultCard");
const finalFareEl = document.getElementById("finalFare");
const resultModeBadgeEl = document.getElementById("resultModeBadge");
const summaryOriginEl = document.getElementById("summaryOrigin");
const summaryDestEl = document.getElementById("summaryDest");
const resultDistanceEl = document.getElementById("resultDistance");
const resultDurationEl = document.getElementById("resultDuration");
const resultBaseFareEl = document.getElementById("resultBaseFare");
const resultMultiplierEl = document.getElementById("resultMultiplier");

const mapCanvas = document.getElementById("map");
const mapRoutePill = document.getElementById("mapRoutePill");
const pillDistance = document.getElementById("pillDistance");
const pillDuration = document.getElementById("pillDuration");
const locateMeBtn = document.getElementById("locateMeBtn");
const mapLoading = document.getElementById("mapLoading");
const mapLoadingText = document.getElementById("mapLoadingText");
const mapFallbackCard = document.getElementById("mapFallbackCard");
const configTitle = document.getElementById("configTitle");
const configMessage = document.getElementById("configMessage");
const retryInitBtn = document.getElementById("retryInitBtn");

// --- UI Helpers ---

function show(el) {
  el.classList.remove("hidden");
}

function hide(el) {
  el.classList.add("hidden");
}

function setStatus(kind, text) {
  statusPill.className = "status-pill";
  if (kind === "loading") statusPill.classList.add("status-loading");
  if (kind === "error") statusPill.classList.add("status-error");
  statusText.textContent = text;
}

function showMsg(el, text) {
  el.textContent = text;
  show(el);
}

function clearMsg(el) {
  el.textContent = "";
  hide(el);
}

function setMapLoading(active, text = "Finding best road route...") {
  mapLoadingText.textContent = text;
  if (active) show(mapLoading);
  else hide(mapLoading);
}

function showConfigIssue(title, htmlMessage) {
  setStatus("error", "Setup Required");
  configTitle.textContent = title;
  configMessage.innerHTML = htmlMessage;
  show(mapFallbackCard);
  hide(locateMeBtn);
}

function formatCurrency(val) {
  return `₹${Number(val).toFixed(2)}`;
}

// Haversine helper ONLY for showing approximate proximity of Nearby Search items in the dropdown
// (Fare calculations ALWAYS use actual Google Maps road distance.)
function approxDistanceKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function formatApproxKm(km) {
  if (km < 1) return `${Math.round(km * 1000)} m`;
  return `${km.toFixed(1)} km`;
}

function updateClearButtons() {
  if (originInput.value.trim()) show(clearOriginBtn);
  else hide(clearOriginBtn);
  if (destInput.value.trim()) show(clearDestBtn);
  else hide(clearDestBtn);
}

function setMapClickTarget(target) {
  state.mapClickTarget = target;
  targetOriginBtn.classList.toggle("active", target === "origin");
  targetDestBtn.classList.toggle("active", target === "destination");
}

function updateCalculateButton() {
  calculateBtn.disabled = !(state.routeDistanceKm !== null && state.routeDistanceKm > 0);
}

function openDropdown(panel, input) {
  show(panel);
  input.setAttribute("aria-expanded", "true");
}

function closeDropdown(panel, input) {
  hide(panel);
  input.setAttribute("aria-expanded", "false");
}

// --- Initialization & Backend Config ---

async function bootstrap() {
  hide(mapFallbackCard);
  setStatus("loading", "Connecting...");

  try {
    const res = await fetch(`${API_BASE}/api/config`);
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const config = await res.json();

    if (!config.mapsEnabled || !config.googleMapsApiKey) {
      showConfigIssue(
        "Google Maps API Key Missing",
        `Set <code>GOOGLE_MAPS_API_KEY</code> in your environment or local <code>.env</code> file, then restart the Spring Boot backend.`
      );
      return;
    }

    state.apiKey = config.googleMapsApiKey;
    loadGoogleMaps(config.googleMapsApiKey);
  } catch (err) {
    showConfigIssue(
      "Java Backend Not Reachable",
      `Could not reach <code>/api/config</code>. Make sure the Spring Boot backend is running on <code>http://localhost:8080</code> and retry.`
    );
  }
}

function loadGoogleMaps(apiKey) {
  if (window.google && window.google.maps) {
    window.initGoogleMap();
    return;
  }

  window.gm_authFailure = () => {
    state.mapsReady = false;
    showConfigIssue(
      "Google Maps Authentication Failed",
      `Check that your <code>GOOGLE_MAPS_API_KEY</code> is valid, billing is enabled, and <b>Maps JavaScript API</b>, <b>Places API</b>, <b>Directions API</b>, and <b>Geocoding API</b> are enabled.`
    );
  };

  const existing = document.getElementById("googleMapsScript");
  if (existing) existing.remove();

  const script = document.createElement("script");
  script.id = "googleMapsScript";
  script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&libraries=places&callback=initGoogleMap`;
  script.async = true;
  script.defer = true;
  script.onerror = () => {
    showConfigIssue(
      "Could Not Load Google Maps",
      `Failed to load the Google Maps JavaScript API script. Check your network connection or API key restrictions.`
    );
  };
  document.head.appendChild(script);
}

window.initGoogleMap = function initGoogleMap() {
  state.mapsReady = true;
  hide(mapFallbackCard);
  setStatus("live", "Live Maps Ready");

  state.map = new google.maps.Map(mapCanvas, {
    center: KERALA_CENTER,
    zoom: 8,
    mapTypeControl: false,
    streetViewControl: false,
    fullscreenControl: false
  });

  state.directionsService = new google.maps.DirectionsService();
  state.directionsRenderer = new google.maps.DirectionsRenderer({
    map: state.map,
    suppressMarkers: true,
    polylineOptions: {
      strokeColor: "#0f5132",
      strokeWeight: 5,
      strokeOpacity: 0.9
    }
  });
  state.geocoder = new google.maps.Geocoder();
  state.autocompleteService = new google.maps.places.AutocompleteService();
  state.placesService = new google.maps.places.PlacesService(state.map);

  show(locateMeBtn);

  state.map.addListener("click", (event) => {
    closeDropdown(originDropdown, originInput);
    closeDropdown(destDropdown, destInput);
    if (state.mapClickTarget === "origin") {
      setOriginLocation(event.latLng, null);
      setMapClickTarget("destination");
    } else {
      setDestinationLocation(event.latLng, null);
      setMapClickTarget("origin");
    }
  });
};

// --- Markers & Route Calculation ---

function circleMarkerIcon(fillColor, scale = 9) {
  return {
    path: google.maps.SymbolPath.CIRCLE,
    fillColor,
    fillOpacity: 1,
    strokeColor: "#ffffff",
    strokeWeight: 2.5,
    scale
  };
}

function setUserPositionMarker(latLng) {
  if (!state.map) return;
  if (!state.userMarker) {
    state.userMarker = new google.maps.Marker({
      position: latLng,
      map: state.map,
      title: "Your Current Location",
      zIndex: 10,
      icon: {
        path: google.maps.SymbolPath.CIRCLE,
        fillColor: "#2563eb",
        fillOpacity: 1,
        strokeColor: "#ffffff",
        strokeWeight: 3,
        scale: 7.5
      }
    });
  } else {
    state.userMarker.setPosition(latLng);
  }
}

function setOriginLocation(latLng, label) {
  state.originLatLng = latLng;

  if (!state.originMarker) {
    state.originMarker = new google.maps.Marker({
      position: latLng,
      map: state.map,
      title: "Starting Location",
      zIndex: 20,
      icon: circleMarkerIcon("#198754", 10)
    });
  } else {
    state.originMarker.setPosition(latLng);
  }

  if (label) {
    state.originLabel = label;
    originInput.value = label;
    updateClearButtons();
  } else {
    reverseGeocode(latLng, (addr) => {
      state.originLabel = addr;
      originInput.value = addr;
      updateClearButtons();
      updateSummaryAddresses();
    });
  }

  if (!state.destLatLng) {
    state.map.panTo(latLng);
    state.map.setZoom(Math.max(state.map.getZoom(), 14));
  }

  updateSummaryAddresses();
  calculateRoadRoute();
}

function setDestinationLocation(latLng, label) {
  state.destLatLng = latLng;

  if (!state.destMarker) {
    state.destMarker = new google.maps.Marker({
      position: latLng,
      map: state.map,
      title: "Destination",
      zIndex: 20,
      icon: circleMarkerIcon("#dc2626", 10)
    });
  } else {
    state.destMarker.setPosition(latLng);
  }

  if (label) {
    state.destLabel = label;
    destInput.value = label;
    updateClearButtons();
  } else {
    reverseGeocode(latLng, (addr) => {
      state.destLabel = addr;
      destInput.value = addr;
      updateClearButtons();
      updateSummaryAddresses();
    });
  }

  if (!state.originLatLng) {
    state.map.panTo(latLng);
    state.map.setZoom(Math.max(state.map.getZoom(), 14));
  }

  updateSummaryAddresses();
  calculateRoadRoute();
}

function reverseGeocode(latLng, callback) {
  state.geocoder.geocode({ location: latLng }, (results, status) => {
    if (status === "OK" && results && results[0]) {
      callback(results[0].formatted_address);
    } else {
      const lat = typeof latLng.lat === "function" ? latLng.lat() : latLng.lat;
      const lng = typeof latLng.lng === "function" ? latLng.lng() : latLng.lng;
      callback(`${lat.toFixed(5)}, ${lng.toFixed(5)}`);
    }
  });
}

function updateSummaryAddresses() {
  summaryOriginEl.textContent = state.originLabel || "-";
  summaryDestEl.textContent = state.destLabel || "-";
}

function calculateRoadRoute() {
  clearMsg(routeError);
  clearMsg(fareError);

  if (!state.originLatLng || !state.destLatLng) {
    state.routeDistanceKm = null;
    state.routeDurationText = "";
    hide(mapRoutePill);
    updateCalculateButton();
    return;
  }

  setMapLoading(true, "Calculating actual road route...");

  state.directionsService.route(
    {
      origin: state.originLatLng,
      destination: state.destLatLng,
      travelMode: google.maps.TravelMode.DRIVING
    },
    (result, status) => {
      setMapLoading(false);

      if (status === google.maps.DirectionsStatus.OK && result.routes.length > 0) {
        state.directionsRenderer.setDirections(result);
        const leg = result.routes[0].legs[0];

        // Actual road distance in km (never straight-line)
        state.routeDistanceKm = leg.distance.value / 1000;
        state.routeDurationText = leg.duration ? leg.duration.text : "N/A";

        // Fit map cleanly to the full route
        if (result.routes[0].bounds) {
          state.map.fitBounds(result.routes[0].bounds, 56);
        }

        pillDistance.textContent = `${state.routeDistanceKm.toFixed(2)} km`;
        pillDuration.textContent = state.routeDurationText;
        show(mapRoutePill);

        updateCalculateButton();

        if (state.hasCalculatedOnce) {
          calculateFareFromBackend();
        }
      } else {
        state.directionsRenderer.setDirections({ routes: [] });
        state.routeDistanceKm = null;
        state.routeDurationText = "";
        hide(mapRoutePill);
        hide(resultCard);
        updateCalculateButton();

        showMsg(
          routeError,
          `No drivable road route found (${status}). Try selecting nearby accessible locations.`
        );
      }
    }
  );
}

// --- Smart Geolocation & Real Nearby Places Discovery ---

function requestUserLocationAndNearby({ centerMap = false } = {}) {
  if (!navigator.geolocation) {
    state.geoStatus = "denied";
    showMsg(locationNotice, "Geolocation is not supported by this browser. Please search manually.");
    renderOriginDefaultDropdown();
    return;
  }

  if (state.geoStatus === "granted" && state.userLatLng) {
    if (centerMap && state.map) {
      state.map.panTo(state.userLatLng);
      state.map.setZoom(15);
    }
    if (!state.nearbyLoaded) {
      fetchNearbyPlaces(state.userLatLng);
    } else {
      renderOriginDefaultDropdown();
    }
    return;
  }

  if (state.geoStatus === "loading") {
    renderOriginDefaultDropdown();
    return;
  }

  state.geoStatus = "loading";
  renderOriginDefaultDropdown();

  navigator.geolocation.getCurrentPosition(
    (pos) => {
      state.geoStatus = "granted";
      clearMsg(locationNotice);

      const latLng = new google.maps.LatLng(pos.coords.latitude, pos.coords.longitude);
      state.userLatLng = latLng;
      setUserPositionMarker(latLng);

      if (centerMap || (!state.originLatLng && !state.destLatLng)) {
        state.map.panTo(latLng);
        state.map.setZoom(14);
      }

      reverseGeocode(latLng, (addr) => {
        state.userAddress = addr;
        renderOriginDefaultDropdown();
      });

      fetchNearbyPlaces(latLng);
    },
    (err) => {
      state.geoStatus = "denied";
      const message =
        err.code === err.PERMISSION_DENIED
          ? "Location permission was denied. You can search manually or click the map."
          : "Could not detect your current location. You can search manually.";
      showMsg(locationNotice, message);
      renderOriginDefaultDropdown();
    },
    {
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 60000
    }
  );
}

function fetchNearbyPlaces(latLng) {
  if (!state.placesService) return;

  const requestTypes = [
    ["bus_station", "transit_station", "train_station"],
    ["shopping_mall", "hospital"],
    ["university", "tourist_attraction"]
  ];

  const allResults = new Map();
  let completed = 0;

  requestTypes.forEach((types) => {
    state.placesService.nearbySearch(
      {
        location: latLng,
        rankBy: google.maps.places.RankBy.DISTANCE,
        type: types[0]
      },
      (results, status) => {
        completed += 1;

        if (status === google.maps.places.PlacesServiceStatus.OK && results) {
          results.slice(0, 3).forEach((place) => {
            if (!place.place_id || allResults.has(place.place_id) || !place.geometry?.location) {
              return;
            }
            const distKm = approxDistanceKm(
              latLng.lat(),
              latLng.lng(),
              place.geometry.location.lat(),
              place.geometry.location.lng()
            );
            allResults.set(place.place_id, {
              placeId: place.place_id,
              name: place.name,
              vicinity: place.vicinity || "",
              location: place.geometry.location,
              category: prettyCategory(types[0]),
              distKm
            });
          });
        }

        if (completed === requestTypes.length) {
          // If RankBy.DISTANCE returned fewer than 6, run one broader radius query
          if (allResults.size < 6) {
            state.placesService.nearbySearch(
              {
                location: latLng,
                radius: 5000,
                type: "point_of_interest"
              },
              (extraResults, extraStatus) => {
                if (extraStatus === google.maps.places.PlacesServiceStatus.OK && extraResults) {
                  extraResults.forEach((place) => {
                    if (allResults.size >= 8) return;
                    if (!place.place_id || allResults.has(place.place_id) || !place.geometry?.location) {
                      return;
                    }
                    const distKm = approxDistanceKm(
                      latLng.lat(),
                      latLng.lng(),
                      place.geometry.location.lat(),
                      place.geometry.location.lng()
                    );
                    allResults.set(place.place_id, {
                      placeId: place.place_id,
                      name: place.name,
                      vicinity: place.vicinity || "",
                      location: place.geometry.location,
                      category: prettyCategory((place.types && place.types[0]) || "landmark"),
                      distKm
                    });
                  });
                }
                finalizeNearbyPlaces(allResults);
              }
            );
          } else {
            finalizeNearbyPlaces(allResults);
          }
        }
      }
    );
  });
}

function finalizeNearbyPlaces(placeMap) {
  state.nearbyPlaces = Array.from(placeMap.values())
    .sort((a, b) => a.distKm - b.distKm)
    .slice(0, 6);
  state.nearbyLoaded = true;
  if (!originDropdown.classList.contains("hidden") && originInput.value.trim().length < 2) {
    renderOriginDefaultDropdown();
  }
}

function prettyCategory(type) {
  const map = {
    bus_station: "Bus Station",
    transit_station: "Transit Station",
    train_station: "Railway Station",
    shopping_mall: "Shopping Mall",
    hospital: "Hospital",
    university: "College",
    tourist_attraction: "Landmark",
    point_of_interest: "Nearby Place"
  };
  return map[type] || "Nearby Place";
}

function categoryIcon(category) {
  if (category.includes("Bus")) return "🚌";
  if (category.includes("Rail") || category.includes("Transit")) return "🚆";
  if (category.includes("Mall")) return "🛍️";
  if (category.includes("Hospital")) return "🏥";
  if (category.includes("College")) return "🎓";
  return "📍";
}

function renderOriginDefaultDropdown() {
  originDropdown.innerHTML = "";

  if (state.geoStatus === "loading") {
    const div = document.createElement("div");
    div.className = "dd-state";
    div.textContent = "Detecting your current location...";
    originDropdown.appendChild(div);
    return;
  }

  if (state.geoStatus === "granted" && state.userLatLng) {
    const curBtn = document.createElement("button");
    curBtn.type = "button";
    curBtn.className = "dd-item current-loc";
    curBtn.innerHTML = `
      <span class="dd-icon" aria-hidden="true">📍</span>
      <span class="dd-body">
        <span class="dd-title">Your Current Location</span>
        <span class="dd-sub">${escapeHtml(state.userAddress || "Use my current location")}</span>
      </span>
    `;
    curBtn.addEventListener("click", () => {
      setOriginLocation(state.userLatLng, state.userAddress || "Your Current Location");
      closeDropdown(originDropdown, originInput);
    });
    originDropdown.appendChild(curBtn);

    const header = document.createElement("div");
    header.className = "dd-section-label";
    header.textContent = "Nearby Places";
    originDropdown.appendChild(header);

    if (!state.nearbyLoaded) {
      const loadingDiv = document.createElement("div");
      loadingDiv.className = "dd-state";
      loadingDiv.textContent = "Finding nearby places...";
      originDropdown.appendChild(loadingDiv);
    } else if (state.nearbyPlaces.length === 0) {
      const emptyDiv = document.createElement("div");
      emptyDiv.className = "dd-state";
      emptyDiv.textContent = "No nearby places found. Type to search.";
      originDropdown.appendChild(emptyDiv);
    } else {
      state.nearbyPlaces.forEach((place) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "dd-item";
        btn.innerHTML = `
          <span class="dd-icon" aria-hidden="true">${categoryIcon(place.category)}</span>
          <span class="dd-body">
            <span class="dd-title">${escapeHtml(place.name)}</span>
            <span class="dd-sub">${escapeHtml(place.category)}${place.vicinity ? ` · ${escapeHtml(place.vicinity)}` : ""}</span>
          </span>
          <span class="dd-dist">${formatApproxKm(place.distKm)}</span>
        `;
        btn.addEventListener("click", () => {
          const label = place.vicinity ? `${place.name}, ${place.vicinity}` : place.name;
          setOriginLocation(place.location, label);
          closeDropdown(originDropdown, originInput);
        });
        originDropdown.appendChild(btn);
      });
    }
    return;
  }

  const fallback = document.createElement("div");
  fallback.className = "dd-state";
  fallback.textContent =
    state.geoStatus === "denied"
      ? "Type a location to search or click directly on the map."
      : "Click to allow location access or type to search.";
  originDropdown.appendChild(fallback);
}

// --- Google Places Autocomplete Dropdown ---

function searchAutocomplete(query, dropdownEl, inputEl, onPlaceSelected) {
  if (!state.autocompleteService) return;

  if (query.trim().length < 2) {
    if (inputEl === originInput) {
      renderOriginDefaultDropdown();
    } else {
      dropdownEl.innerHTML = `<div class="dd-state">Type a destination name or address to search.</div>`;
    }
    return;
  }

  state.autocompleteService.getPlacePredictions(
    {
      input: query,
      componentRestrictions: { country: "in" },
      bounds: KERALA_BOUNDS_LITERAL
    },
    (predictions, status) => {
      dropdownEl.innerHTML = "";

      if (status !== google.maps.places.PlacesServiceStatus.OK || !predictions || predictions.length === 0) {
        dropdownEl.innerHTML = `<div class="dd-state">No matching places found.</div>`;
        return;
      }

      const header = document.createElement("div");
      header.className = "dd-section-label";
      header.textContent = "Search Results";
      dropdownEl.appendChild(header);

      predictions.slice(0, 6).forEach((pred) => {
        const mainText = pred.structured_formatting?.main_text || pred.description;
        const secondaryText = pred.structured_formatting?.secondary_text || "";

        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "dd-item";
        btn.innerHTML = `
          <span class="dd-icon" aria-hidden="true">📍</span>
          <span class="dd-body">
            <span class="dd-title">${escapeHtml(mainText)}</span>
            <span class="dd-sub">${escapeHtml(secondaryText)}</span>
          </span>
        `;
        btn.addEventListener("click", () => {
          resolvePlaceDetails(pred.place_id, pred.description, onPlaceSelected);
          closeDropdown(dropdownEl, inputEl);
        });
        dropdownEl.appendChild(btn);
      });
    }
  );
}

function resolvePlaceDetails(placeId, fallbackLabel, callback) {
  state.placesService.getDetails(
    {
      placeId,
      fields: ["geometry", "formatted_address", "name"]
    },
    (place, status) => {
      if (status === google.maps.places.PlacesServiceStatus.OK && place?.geometry?.location) {
        const label = place.formatted_address || place.name || fallbackLabel;
        callback(place.geometry.location, label);
      } else {
        showMsg(routeError, "Could not load details for the selected place. Please try another.");
      }
    }
  );
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// --- Fare Calculation (Java Spring Boot REST API Only — No Duplicated JS Math) ---

async function calculateFareFromBackend() {
  clearMsg(fareError);

  if (state.routeDistanceKm === null || state.routeDistanceKm <= 0) {
    showMsg(fareError, "Please select both a starting location and destination first.");
    return;
  }

  calculateBtn.disabled = true;
  const origText = calculateBtn.textContent;
  calculateBtn.textContent = "Calculating...";

  try {
    const response = await fetch(`${API_BASE}/api/fare/calculate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        distance: Number(state.routeDistanceKm.toFixed(2)),
        transportMode: state.selectedMode
      })
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || `HTTP ${response.status}`);
    }

    state.hasCalculatedOnce = true;

    finalFareEl.textContent = formatCurrency(data.finalFare);
    resultModeBadgeEl.textContent = data.transportMode;
    updateSummaryAddresses();
    resultDistanceEl.textContent = `${Number(data.distance).toFixed(2)} km`;
    resultDurationEl.textContent = state.routeDurationText || "-";
    resultBaseFareEl.textContent = formatCurrency(data.baseFare);
    resultMultiplierEl.textContent = `${Number(data.multiplier).toFixed(1)}x`;

    show(resultCard);
  } catch (err) {
    showMsg(
      fareError,
      `Could not calculate fare via Java backend (/api/fare/calculate): ${err.message}`
    );
  } finally {
    calculateBtn.textContent = origText;
    updateCalculateButton();
  }
}

// --- Event Wiring ---

function bindEvents() {
  retryInitBtn.addEventListener("click", bootstrap);

  targetOriginBtn.addEventListener("click", () => setMapClickTarget("origin"));
  targetDestBtn.addEventListener("click", () => setMapClickTarget("destination"));

  locateMeBtn.addEventListener("click", () => {
    if (!state.mapsReady) return;
    requestUserLocationAndNearby({ centerMap: true });
  });

  // Starting Location smart dropdown
  originInput.addEventListener("focus", () => {
    if (!state.mapsReady) return;
    closeDropdown(destDropdown, destInput);
    openDropdown(originDropdown, originInput);
    if (originInput.value.trim().length < 2) {
      requestUserLocationAndNearby({ centerMap: false });
    }
  });

  originInput.addEventListener("input", () => {
    updateClearButtons();
    if (!state.mapsReady) return;
    openDropdown(originDropdown, originInput);
    clearTimeout(state.originSearchTimer);
    state.originSearchTimer = setTimeout(() => {
      searchAutocomplete(originInput.value, originDropdown, originInput, setOriginLocation);
    }, 240);
  });

  // Destination smart dropdown
  destInput.addEventListener("focus", () => {
    if (!state.mapsReady) return;
    closeDropdown(originDropdown, originInput);
    openDropdown(destDropdown, destInput);
    if (destInput.value.trim().length < 2) {
      destDropdown.innerHTML = `<div class="dd-state">Type a destination in Kerala or click on the map.</div>`;
    }
  });

  destInput.addEventListener("input", () => {
    updateClearButtons();
    if (!state.mapsReady) return;
    openDropdown(destDropdown, destInput);
    clearTimeout(state.destSearchTimer);
    state.destSearchTimer = setTimeout(() => {
      searchAutocomplete(destInput.value, destDropdown, destInput, setDestinationLocation);
    }, 240);
  });

  // Clear buttons
  clearOriginBtn.addEventListener("click", () => {
    originInput.value = "";
    state.originLabel = "";
    state.originLatLng = null;
    if (state.originMarker) {
      state.originMarker.setMap(null);
      state.originMarker = null;
    }
    if (state.directionsRenderer) {
      state.directionsRenderer.setDirections({ routes: [] });
    }
    state.routeDistanceKm = null;
    state.routeDurationText = "";
    hide(mapRoutePill);
    hide(resultCard);
    clearMsg(routeError);
    updateClearButtons();
    updateCalculateButton();
    originInput.focus();
  });

  clearDestBtn.addEventListener("click", () => {
    destInput.value = "";
    state.destLabel = "";
    state.destLatLng = null;
    if (state.destMarker) {
      state.destMarker.setMap(null);
      state.destMarker = null;
    }
    if (state.directionsRenderer) {
      state.directionsRenderer.setDirections({ routes: [] });
    }
    state.routeDistanceKm = null;
    state.routeDurationText = "";
    hide(mapRoutePill);
    hide(resultCard);
    clearMsg(routeError);
    updateClearButtons();
    updateCalculateButton();
    destInput.focus();
  });

  // Swap Start & Destination
  swapBtn.addEventListener("click", () => {
    if (!state.originLatLng && !state.destLatLng) return;

    const tmpLoc = state.originLatLng;
    const tmpLabel = state.originLabel;
    state.originLatLng = state.destLatLng;
    state.originLabel = state.destLabel;
    state.destLatLng = tmpLoc;
    state.destLabel = tmpLabel;

    originInput.value = state.originLabel;
    destInput.value = state.destLabel;

    if (state.originLatLng) {
      if (!state.originMarker) {
        state.originMarker = new google.maps.Marker({
          position: state.originLatLng,
          map: state.map,
          title: "Starting Location",
          icon: circleMarkerIcon("#198754", 10)
        });
      } else {
        state.originMarker.setPosition(state.originLatLng);
      }
    } else if (state.originMarker) {
      state.originMarker.setMap(null);
      state.originMarker = null;
    }

    if (state.destLatLng) {
      if (!state.destMarker) {
        state.destMarker = new google.maps.Marker({
          position: state.destLatLng,
          map: state.map,
          title: "Destination",
          icon: circleMarkerIcon("#dc2626", 10)
        });
      } else {
        state.destMarker.setPosition(state.destLatLng);
      }
    } else if (state.destMarker) {
      state.destMarker.setMap(null);
      state.destMarker = null;
    }

    updateClearButtons();
    updateSummaryAddresses();
    calculateRoadRoute();
  });

  // Close dropdowns on outside click
  document.addEventListener("click", (event) => {
    if (!document.getElementById("originCombo").contains(event.target)) {
      closeDropdown(originDropdown, originInput);
    }
    if (!document.getElementById("destCombo").contains(event.target)) {
      closeDropdown(destDropdown, destInput);
    }
  });

  // Transport mode cards
  transportCards.forEach((card) => {
    card.addEventListener("click", () => {
      transportCards.forEach((c) => {
        c.classList.remove("selected");
        c.setAttribute("aria-checked", "false");
      });
      card.classList.add("selected");
      card.setAttribute("aria-checked", "true");
      state.selectedMode = card.dataset.mode;

      if (state.routeDistanceKm !== null && state.routeDistanceKm > 0) {
        calculateFareFromBackend();
      }
    });
  });

  calculateBtn.addEventListener("click", calculateFareFromBackend);
}

document.addEventListener("DOMContentLoaded", () => {
  bindEvents();
  bootstrap();
});
