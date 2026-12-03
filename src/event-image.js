const sharp = require("sharp");

function escapeXml(v) {
  return String(v || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function cleanText(v, max = 42) {
  const t = String(v || "").replace(/<@!?(\d+)>/g, "").replace(/\s+/g, " ").trim();
  if (!t) return "Ayame";
  return t.length > max ? `${t.slice(0, max - 1)}...` : t;
}

function lines(v, maxLength = 48, maxLines = 2) {
  const words = cleanText(v, maxLength * maxLines).split(" ");
  const result = [];
  let current = "";
  for (const w of words) {
    const next = current ? `${current} ${w}` : w;
    if (next.length > maxLength && current) {
      result.push(current);
      current = w;
    } else current = next;
    if (result.length >= maxLines) break;
  }
  if (current && result.length < maxLines) result.push(current);
  return result.length ? result : ["AYME"];
}

function textRows(items, startY, fontSize, color = "#fff", weight = 800) {
  return items.map((line, i) =>
    `<text x="600" y="${startY + i * (fontSize + 14)}" text-anchor="middle" fill="${color}" font-size="${fontSize}" font-weight="${weight}" font-family="Arial, DejaVu Sans, sans-serif">${escapeXml(line)}</text>`
  ).join("\n");
}

function titleLayout(v) {
  const text = cleanText(v, 96);
  const lineLength = text.length > 58 ? 24 : text.length > 42 ? 27 : text.length > 30 ? 30 : 34;
  const titleLines = lines(text, lineLength, 3);
  const longest = Math.max(...titleLines.map((l) => l.length));
  let fontSize = 72;
  if (titleLines.length >= 3) fontSize = 50;
  else if (titleLines.length === 2) fontSize = longest > 29 ? 56 : 62;
  else if (longest > 26) fontSize = 60;

  const startY = titleLines.length >= 3 ? 220 : titleLines.length === 2 ? 244 : 278;
  const bottomY = startY + (titleLines.length - 1) * (fontSize + 14);
  return { lines: titleLines, fontSize, startY, subtitleY: Math.max(408, bottomY + fontSize + 44) };
}

async function renderCard({ label, title, subtitle = "", footer = "", tone = "violet" }) {
  const palette = {
    violet: ["#2b1238", "#5b174f", "#120b1c", "#f0abfc", "#f9d76a"],
    gold: ["#2f1f05", "#7c3f00", "#120b1c", "#fde68a", "#f0abfc"],
  }[tone] || ["#2b1238", "#5b174f", "#120b1c", "#f0abfc", "#f9d76a"];

  const titleBlock = titleLayout(title);
  const subtitleLines = lines(subtitle, 42, 2);
  const safeLabel = escapeXml(cleanText(label, 30).toUpperCase());
  const safeFooter = escapeXml(cleanText(footer, 62));

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg width="1200" height="630" viewBox="0 0 1200 630" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${palette[0]}"/>
      <stop offset="48%" stop-color="${palette[1]}"/>
      <stop offset="100%" stop-color="${palette[2]}"/>
    </linearGradient>
    <filter id="soft"><feGaussianBlur stdDeviation="24"/></filter>
    <filter id="shadow" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="16" stdDeviation="18" flood-color="#000000" flood-opacity="0.45"/>
    </filter>
  </defs>
  <rect width="1200" height="630" rx="44" fill="url(#bg)"/>
  <circle cx="210" cy="135" r="210" fill="${palette[3]}" opacity="0.26" filter="url(#soft)"/>
  <circle cx="990" cy="500" r="245" fill="${palette[4]}" opacity="0.20" filter="url(#soft)"/>
  <rect x="46" y="44" width="1108" height="542" rx="38" fill="rgba(255,255,255,0.055)" stroke="${palette[4]}" stroke-opacity="0.52" stroke-width="3"/>
  <g opacity="0.55">
    <path d="M102 140 H300" stroke="${palette[4]}" stroke-width="5" stroke-linecap="round"/>
    <path d="M900 490 H1098" stroke="${palette[3]}" stroke-width="5" stroke-linecap="round"/>
    <circle cx="154" cy="470" r="8" fill="${palette[4]}"/>
    <circle cx="1036" cy="132" r="8" fill="${palette[3]}"/>
  </g>
  <g filter="url(#shadow)">
    <text x="600" y="138" text-anchor="middle" fill="${palette[4]}" font-size="31" font-weight="900" letter-spacing="6" font-family="Arial, DejaVu Sans, sans-serif">${safeLabel}</text>
    ${textRows(titleBlock.lines, titleBlock.startY, titleBlock.fontSize, "#ffffff", 900)}
    ${textRows(subtitleLines, titleBlock.subtitleY, titleBlock.subtitleY > 420 ? 36 : 42, "#f7d7ff", 800)}
    <rect x="366" y="486" width="468" height="4" rx="2" fill="${palette[4]}" opacity="0.78"/>
    <text x="600" y="545" text-anchor="middle" fill="#fff5f7" font-size="28" font-weight="750" font-family="Arial, DejaVu Sans, sans-serif">${safeFooter}</text>
  </g>
</svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

function generateBirthdaysListImage({ count }) {
  return renderCard({
    label: "Ayame",
    title: "Дни рождения",
    subtitle: count ? `Записей: ${count}` : "Праздники семьи",
    footer: "Ayame Family",
    tone: "gold",
  });
}

module.exports = { generateBirthdaysListImage };