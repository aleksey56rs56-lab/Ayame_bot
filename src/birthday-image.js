const sharp = require("sharp");

function escapeXml(value) {
  return String(value || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function stripMentions(value) {
  return String(value || "").replace(/<@!?(\d+)>/g, "").replace(/\s+/g, " ").trim();
}

function fitText(value, maxLength = 34) {
  const text = stripMentions(value);
  if (!text) return "Ayame";
  return text.length > maxLength ? `${text.slice(0, maxLength - 1)}...` : text;
}

async function generateBirthdayImage({ displayName = "" } = {}) {
  const name = escapeXml(fitText(displayName));
  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg width="1200" height="630" viewBox="0 0 1200 630" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#2b1238"/>
      <stop offset="46%" stop-color="#5b174f"/>
      <stop offset="100%" stop-color="#120b1c"/>
    </linearGradient>
    <filter id="shadow" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="16" stdDeviation="18" flood-color="#000000" flood-opacity="0.45"/>
    </filter>
    <filter id="soft"><feGaussianBlur stdDeviation="18"/></filter>
  </defs>
  <rect width="1200" height="630" rx="44" fill="url(#bg)"/>
  <circle cx="240" cy="140" r="210" fill="#7c3aed" opacity="0.32" filter="url(#soft)"/>
  <circle cx="980" cy="500" r="240" fill="#f59e0b" opacity="0.2" filter="url(#soft)"/>
  <rect x="44" y="44" width="1112" height="542" rx="38" fill="rgba(255,255,255,0.055)" stroke="#f9d76a" stroke-opacity="0.55" stroke-width="3"/>
  <g opacity="0.58">
    <circle cx="156" cy="112" r="8" fill="#f9d76a"/>
    <circle cx="1018" cy="134" r="7" fill="#f0abfc"/>
    <circle cx="1080" cy="450" r="9" fill="#f9d76a"/>
    <circle cx="116" cy="470" r="6" fill="#f0abfc"/>
  </g>
  <g filter="url(#shadow)">
    <text x="600" y="232" text-anchor="middle" fill="#fff7cc" font-size="88" font-weight="900" font-family="Arial, DejaVu Sans, sans-serif">С днем рождения!</text>
    <text x="600" y="333" text-anchor="middle" fill="#ffffff" font-size="56" font-weight="800" font-family="Arial, DejaVu Sans, sans-serif">${name}</text>
    <text x="600" y="408" text-anchor="middle" fill="#f7d7ff" font-size="30" font-weight="600" letter-spacing="4" font-family="Arial, DejaVu Sans, sans-serif">Ayame Family</text>
  </g>
  <rect x="376" y="456" width="448" height="4" rx="2" fill="#f9d76a" opacity="0.75"/>
  <text x="600" y="514" text-anchor="middle" fill="#fff5f7" font-size="28" font-weight="700" font-family="Arial, DejaVu Sans, sans-serif">Желаем яркого дня, удачи и побед</text>
</svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

module.exports = { generateBirthdayImage };