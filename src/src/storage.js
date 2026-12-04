const fs = require("node:fs");
const path = require("node:path");

const dataDir = path.join(__dirname, "..", "data");
const dataPath = path.join(dataDir, "birthdays.json");

const DEFAULT_TEMPLATES = [
  "🎉 {user}, с днём рождения! Пусть этот год принесёт много радости, крепкого здоровья и ярких моментов. Желаем тебе исполнения самых заветных желаний! 🎂",
  "🎂 {user}, поздравляем с днём рождения! Пусть каждый день будет наполнен улыбками, тёплыми встречами и приятными новостями. Счастья тебе и удачи! ✨",
  "🥳 {user}, с праздником! Желаем, чтобы этот год был щедрым на хороших людей, интересные события и большие победы. Будь счастлив! 🎈",
  "🎁 {user}, с днём рождения! Пусть сбудется всё, о чём мечтаешь, а рядом всегда будут те, кто тебя ценит и поддерживает. Здоровья и вдохновения! 💫",
  "🌟 {user}, поздравляем! Пусть этот год станет для тебя годом новых возможностей, ярких впечатлений и спокойных, счастливых дней. 🎉",
  "💛 {user}, с днём рождения! Желаем тебе тепла, уверенности в себе, удачи во всех начинаниях и как можно больше поводов улыбаться. 🎂",
  "🎊 {user}, с праздником! Пусть жизнь радует приятными сюрпризами, а каждый день приносит что-то хорошее. 🥂",
  "✨ {user}, поздравляем с днём рождения! Пусть рядом будут любимые люди, в делах — удача, а в сердце — спокойствие и радость. 🎈",
  "🎈 {user}, с днём рождения! Желаем тебе много сил, вдохновения и ярких событий в этом году. Пусть всё задуманное обязательно сбудется! 🎁",
  "💫 {user}, с праздником! Пусть этот год подарит тебе больше смеха, меньше забот и много-много приятных моментов. 🌟",
];

const emptyData = {
  birthdays: {},
  birthdayMessages: [],
  birthdayChannelId: "",
  birthdayTemplates: [...DEFAULT_TEMPLATES],
};

function ensureDataFile() {
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
  if (!fs.existsSync(dataPath)) fs.writeFileSync(dataPath, JSON.stringify(emptyData, null, 2));
}

function readData() {
  ensureDataFile();
  try {
    const raw = fs.readFileSync(dataPath, "utf8");
    const parsed = JSON.parse(raw || "{}");
    return {
      ...emptyData,
      ...parsed,
      birthdays: parsed.birthdays || {},
      birthdayMessages: Array.isArray(parsed.birthdayMessages) ? parsed.birthdayMessages : [],
      birthdayTemplates: Array.isArray(parsed.birthdayTemplates) && parsed.birthdayTemplates.length
        ? parsed.birthdayTemplates
        : [...DEFAULT_TEMPLATES],
    };
  } catch {
    fs.writeFileSync(dataPath, JSON.stringify(emptyData, null, 2));
    return { ...emptyData, birthdays: {}, birthdayMessages: [], birthdayTemplates: [...DEFAULT_TEMPLATES] };
  }
}

function writeData(data) {
  ensureDataFile();
  fs.writeFileSync(dataPath, JSON.stringify({ ...emptyData, ...data }, null, 2));
}

function listBirthdays() {
  return Object.values(readData().birthdays || {})
    .sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")));
}

// Хелпер: считаем поле "заданным", только если оно есть в патче и НЕ пустая строка
function hasValue(patch, key) {
  if (!Object.hasOwn(patch, key)) return false;
  const v = patch[key];
  if (v === null || v === undefined) return false;
  if (typeof v === "string" && v.trim() === "") return false;
  return true;
}

function setBirthday(userId, patch) {
  const cleanUserId = String(userId || "").trim();
  if (!cleanUserId) return null;

  const data = readData();
  const current = data.birthdays[cleanUserId] || {};

  // displayName: обновим, если явно пришло непустое значение. Иначе — оставляем старое.
  const displayName = hasValue(patch, "displayName")
    ? String(patch.displayName).trim()
    : String(current.displayName || "").trim();

  const staticId = hasValue(patch, "staticId")
    ? String(patch.staticId).trim()
    : String(current.staticId || "").trim();

  // ВОТ ЗДЕСЬ ГЛАВНАЯ ЗАЩИТА: если date пустой — оставляем старую
  let date;
  if (hasValue(patch, "date")) {
    date = normalizeBirthdayDate(patch.date);
    if (!date) {
      // Если пришло что-то нераспознанное — тоже не трогаем старое
      date = String(current.date || "");
    }
  } else {
    date = String(current.date || "");
  }

  data.birthdays[cleanUserId] = {
    ...current,
    userId: cleanUserId,
    displayName,
    staticId,
    date,
    createdAt: current.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  writeData(data);
  return data.birthdays[cleanUserId];
}

function removeBirthday(userId) {
  const cleanUserId = String(userId || "").trim();
  if (!cleanUserId) return false;
  const data = readData();
  if (!data.birthdays[cleanUserId]) return false;
  delete data.birthdays[cleanUserId];
  writeData(data);
  return true;
}

function syncBirthdayMembers(members) {
  const data = readData();
  const allowed = new Set();
  for (const m of members) {
    const userId = String(m.userId || "").trim();
    if (!userId) continue;
    allowed.add(userId);
    const existing = data.birthdays[userId] || {};
    data.birthdays[userId] = {
      ...existing,
      userId,
      displayName: existing.displayName || String(m.displayName || "").trim(),
      staticId: existing.staticId || "",
      date: existing.date || "",
      createdAt: existing.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }
  for (const userId of Object.keys(data.birthdays)) {
    if (!allowed.has(userId)) delete data.birthdays[userId];
  }
  writeData(data);
  return data.birthdays;
}

function markBirthdayCongratulated(userId, year) {
  const cleanUserId = String(userId || "").trim();
  if (!cleanUserId) return null;
  const data = readData();
  if (!data.birthdays[cleanUserId]) return null;
  data.birthdays[cleanUserId].lastCongratulatedYear = String(year);
  data.birthdays[cleanUserId].congratulatedAt = new Date().toISOString();
  writeData(data);
  return data.birthdays[cleanUserId];
}

function listDueBirthdays(todayKey, year) {
  return listBirthdays().filter((b) => b.date === todayKey && String(b.lastCongratulatedYear || "") !== String(year));
}

function getBirthdayChannelId() {
  return readData().birthdayChannelId || "";
}

function setBirthdayChannelId(channelId) {
  const data = readData();
  data.birthdayChannelId = String(channelId || "").trim();
  writeData(data);
  return data.birthdayChannelId;
}

function listBirthdayMessages(guildId = null) {
  const all = readData().birthdayMessages;
  return guildId ? all.filter((i) => i.guildId === guildId) : all;
}

function addBirthdayMessage(guildId, channelId, messageId) {
  const data = readData();
  data.birthdayMessages = data.birthdayMessages.filter(
    (i) => !(i.guildId === guildId && i.channelId === channelId && i.messageId === messageId)
  );
  data.birthdayMessages.push({ guildId, channelId, messageId, createdAt: new Date().toISOString() });
  writeData(data);
  return data.birthdayMessages;
}

function removeBirthdayMessage(guildId, channelId, messageId) {
  const data = readData();
  data.birthdayMessages = data.birthdayMessages.filter(
    (i) => !(i.guildId === guildId && i.channelId === channelId && i.messageId === messageId)
  );
  writeData(data);
  return data.birthdayMessages;
}

function listBirthdayTemplates() {
  return readData().birthdayTemplates;
}

function setBirthdayTemplates(templates) {
  const data = readData();
  const clean = (Array.isArray(templates) ? templates : [])
    .map((t) => String(t || "").trim())
    .filter(Boolean);
  data.birthdayTemplates = clean.length ? clean : [...DEFAULT_TEMPLATES];
  writeData(data);
  return data.birthdayTemplates;
}

function pickRandomBirthdayTemplate() {
  const list = listBirthdayTemplates();
  return list[Math.floor(Math.random() * list.length)];
}

function normalizeBirthdayDate(value) {
  const text = String(value || "").trim();
  if (!text) return "";

  const iso = text.match(/^\d{4}-(\d{2})-(\d{2})$/);
  if (iso) return `${iso[1]}-${iso[2]}`;

  // Уже канонический вид, в котором бот хранит дату: ММ-ДД.
  // Без этой ветки повторная нормализация читала ММ-ДД как ДД-ММ
  // и либо путала месяц с днём, либо возвращала пустую строку.
  const canonical = text.match(/^(\d{2})-(\d{2})$/);
  if (canonical) {
    const month = Number(canonical[1]);
    const day = Number(canonical[2]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) return text;
  }

  const m = text.match(/^(\d{1,2})[.\-/](\d{1,2})$/);
  if (!m) return "";

  const day = Number(m[1]);
  const month = Number(m[2]);
  if (day < 1 || day > 31 || month < 1 || month > 12) return "";

  return `${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function birthdayDateText(v) {
  return String(v || "").replace(/^(\d{2})-(\d{2})$/, "$2.$1") || "Не указана";
}

function birthdayDateParts(date = new Date(), timezone = "Europe/Moscow") {
  const parts = new Intl.DateTimeFormat("ru-RU", {
    timeZone: timezone, day: "2-digit", month: "2-digit", year: "numeric",
  }).formatToParts(date);
  const v = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return { day: v.day, month: v.month, year: v.year, key: `${v.month}-${v.day}`, text: `${v.day}.${v.month}` };
}

function birthdayDaysLeft(value, timezone = "Europe/Moscow") {
  const m = String(value || "").match(/^(\d{2})-(\d{2})$/);
  if (!m) return Number.POSITIVE_INFINITY;
  const today = birthdayDateParts(new Date(), timezone);
  const year = Number(today.year);
  const todayUtc = Date.UTC(year, Number(today.month) - 1, Number(today.day));
  let bdayUtc = Date.UTC(year, Number(m[1]) - 1, Number(m[2]));
  if (bdayUtc < todayUtc) bdayUtc = Date.UTC(year + 1, Number(m[1]) - 1, Number(m[2]));
  return Math.round((bdayUtc - todayUtc) / (24 * 60 * 60 * 1000));
}

module.exports = {
  DEFAULT_TEMPLATES,
  listBirthdays,
  setBirthday,
  removeBirthday,
  syncBirthdayMembers,
  markBirthdayCongratulated,
  listDueBirthdays,
  getBirthdayChannelId,
  setBirthdayChannelId,
  listBirthdayMessages,
  addBirthdayMessage,
  removeBirthdayMessage,
  listBirthdayTemplates,
  setBirthdayTemplates,
  pickRandomBirthdayTemplate,
  normalizeBirthdayDate,
  birthdayDateText,
  birthdayDateParts,
  birthdayDaysLeft,
};