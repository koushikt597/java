// Vercel Serverless Function: POST /api/fare/calculate
// Mirrors the Java Spring Boot polymorphism model (Transport, Bus, AutoRickshaw, Taxi)
// for static+serverless Vercel deployments. Local development uses Java Spring Boot directly.

class Transport {
  constructor(modeName, multiplier) {
    this.modeName = modeName;
    this.multiplier = multiplier;
  }

  roundTwo(value) {
    return Math.round((value + Number.EPSILON) * 100) / 100;
  }

  calculateBaseFare(distance) {
    if (distance <= 0) {
      throw new Error("Distance must be greater than 0 km.");
    }
    let baseFare = 30.0;
    if (distance > 1.0) baseFare += Math.min(distance - 1.0, 4.0) * 20.0;
    if (distance > 5.0) baseFare += Math.min(distance - 5.0, 5.0) * 15.0;
    if (distance > 10.0) baseFare += (distance - 10.0) * 10.0;
    return this.roundTwo(baseFare);
  }

  calculateFare(distance) {
    const baseFare = this.calculateBaseFare(distance);
    return this.roundTwo(baseFare * this.multiplier);
  }
}

class Bus extends Transport {
  constructor() { super("Bus", 1.0); }
}

class AutoRickshaw extends Transport {
  constructor() { super("Auto Rickshaw", 1.2); }
}

class Taxi extends Transport {
  constructor() { super("Taxi", 1.5); }
}

function createTransport(modeInput) {
  const normalized = String(modeInput || "").trim().toLowerCase();
  if (normalized === "bus") return new Bus();
  if (["auto", "auto rickshaw", "autorickshaw", "auto_rickshaw"].includes(normalized)) {
    return new AutoRickshaw();
  }
  if (normalized === "taxi") return new Taxi();
  throw new Error(`Invalid transport mode: '${modeInput}'. Allowed values: Bus, Auto Rickshaw, Taxi.`);
}

function buildBreakdown(distance, roundTwo) {
  const items = [];
  if (distance <= 1.0) {
    items.push({ label: `First ${distance.toFixed(2)} km (flat minimum)`, amount: 30.0 });
    return items;
  }
  items.push({ label: "First 1 km (flat rate)", amount: 30.0 });

  if (distance > 1.0) {
    const km = roundTwo(Math.min(distance - 1.0, 4.0));
    items.push({ label: `Next ${km.toFixed(2)} km × ₹20`, amount: roundTwo(km * 20.0) });
  }
  if (distance > 5.0) {
    const km = roundTwo(Math.min(distance - 5.0, 5.0));
    items.push({ label: `Next ${km.toFixed(2)} km × ₹15`, amount: roundTwo(km * 15.0) });
  }
  if (distance > 10.0) {
    const km = roundTwo(distance - 10.0);
    items.push({ label: `Above 10 km (${km.toFixed(2)} km × ₹10)`, amount: roundTwo(km * 10.0) });
  }
  return items;
}

module.exports = function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }
  if (req.method !== "POST") {
    return res.status(405).json({ code: "INVALID_ARGUMENT", error: "Method not allowed. Use POST." });
  }

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    const distance = Number(body.distance);
    const transportMode = body.transportMode;

    if (!Number.isFinite(distance) || distance <= 0) {
      return res.status(400).json({ code: "INVALID_ARGUMENT", error: "Distance must be greater than 0 km." });
    }

    const transport = createTransport(transportMode);
    const roundedDistance = transport.roundTwo(distance);
    const baseFare = transport.calculateBaseFare(roundedDistance);
    const finalFare = transport.calculateFare(roundedDistance);
    const breakdown = buildBreakdown(roundedDistance, (v) => transport.roundTwo(v));

    return res.status(200).json({
      distance: roundedDistance,
      transportMode: transport.modeName,
      baseFare,
      multiplier: transport.multiplier,
      finalFare,
      breakdown
    });
  } catch (err) {
    return res.status(400).json({ code: "INVALID_ARGUMENT", error: err.message });
  }
};
