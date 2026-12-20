// Vercel Serverless Function: GET /api/config
// Reads GOOGLE_MAPS_API_KEY from Vercel Project Settings -> Environment Variables.
module.exports = function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  const key = (process.env.GOOGLE_MAPS_API_KEY || "").trim();
  const enabled = key.length > 0 && key.toUpperCase() !== "YOUR_BROWSER_MAPS_API_KEY";

  return res.status(200).json({
    mapsEnabled: enabled,
    googleMapsApiKey: enabled ? key : ""
  });
};
