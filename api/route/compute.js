// Vercel Serverless Function: POST /api/route/compute
// Calls Google Routes API v2 computeRoutes using server-side environment variables.
const ROUTES_API_URL = "https://routes.googleapis.com/directions/v2:computeRoutes";
const FIELD_MASK = "routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline";

function formatDuration(totalSeconds) {
  if (totalSeconds <= 0) return "N/A";
  const mins = Math.max(1, Math.round(totalSeconds / 60));
  if (mins < 60) return `${mins} min`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem === 0 ? `${hrs} hr` : `${hrs} hr ${rem} min`;
}

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }
  if (req.method !== "POST") {
    return res.status(405).json({ code: "INVALID_ARGUMENT", error: "Method not allowed. Use POST." });
  }

  let apiKey = (process.env.GOOGLE_ROUTES_SERVER_API_KEY || "").trim();
  if (!apiKey || apiKey.toUpperCase() === "YOUR_SERVER_ROUTES_API_KEY") {
    apiKey = (process.env.GOOGLE_MAPS_API_KEY || "").trim();
  }
  if (!apiKey || apiKey.toUpperCase() === "YOUR_BROWSER_MAPS_API_KEY") {
    return res.status(503).json({
      code: "REQUEST_DENIED",
      error: "Routes API key is not configured in Vercel environment variables."
    });
  }

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    const { originLat, originLng, destLat, destLng } = body;

    if ([originLat, originLng, destLat, destLng].some((v) => typeof v !== "number" || !Number.isFinite(v))) {
      return res.status(400).json({ code: "INVALID_ARGUMENT", error: "Valid origin and destination coordinates are required." });
    }

    const googleRes = await fetch(ROUTES_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask": FIELD_MASK
      },
      body: JSON.stringify({
        origin: { location: { latLng: { latitude: originLat, longitude: originLng } } },
        destination: { location: { latLng: { latitude: destLat, longitude: destLng } } },
        travelMode: "DRIVE",
        routingPreference: "TRAFFIC_UNAWARE"
      })
    });

    const data = await googleRes.json().catch(() => ({}));

    if (!googleRes.ok) {
      const status = data?.error?.status || "";
      const message = data?.error?.message || googleRes.statusText;
      if (googleRes.status === 403 || status === "PERMISSION_DENIED") {
        return res.status(403).json({
          code: "REQUEST_DENIED",
          error: `Google Routes API access denied: ${message}`
        });
      }
      if (googleRes.status === 429 || status === "RESOURCE_EXHAUSTED") {
        return res.status(429).json({
          code: "OVER_QUERY_LIMIT",
          error: "Google Routes API quota exceeded."
        });
      }
      return res.status(googleRes.status).json({
        code: status === "INVALID_ARGUMENT" ? "INVALID_ARGUMENT" : "REQUEST_DENIED",
        error: `Google Routes API error: ${message}`
      });
    }

    const route = data?.routes?.[0];
    const distanceMeters = Number(route?.distanceMeters || -1);
    const encodedPolyline = route?.polyline?.encodedPolyline || "";
    const durationSeconds = Math.round(parseFloat(String(route?.duration || "0s").replace("s", "")) || 0);

    if (distanceMeters <= 0 || !encodedPolyline) {
      return res.status(404).json({
        code: "ZERO_RESULTS",
        error: "No suitable road route was found between the selected locations."
      });
    }

    return res.status(200).json({
      distanceMeters,
      distanceKm: Math.round((distanceMeters / 1000 + Number.EPSILON) * 100) / 100,
      durationSeconds,
      durationText: formatDuration(durationSeconds),
      encodedPolyline
    });
  } catch (err) {
    return res.status(503).json({
      code: "NETWORK_ERROR",
      error: `Network error calling Google Routes API: ${err.message}`
    });
  }
};
