const fs = require("node:fs");
const path = require("node:path");
const util = require("node:util");

const projectDir = path.join(__dirname, "..");
const logDir = path.join(projectDir, "data", "logs");
const botLogPath = path.join(logDir, "bot.log");
const changesLogPath = path.join(logDir, "changes.log");

function ensureLogDir() {
  fs.mkdirSync(logDir, { recursive: true });
}

function formatParts(parts) {
  return parts
    .map((p) => (p instanceof Error ? p.stack || p.message : typeof p === "string" ? p : util.inspect(p, { depth: 6 })))
    .join(" ");
}

function writeLog(filePath, level, parts) {
  ensureLogDir();
  const line = `[${new Date().toLocaleString("ru-RU")}] [${level}] ${formatParts(parts)}\n`;
  fs.appendFileSync(filePath, line, "utf8");
}

function botLog(level, ...parts) {
  writeLog(botLogPath, level, parts);
}

function changeLog(action, details = {}) {
  const text = typeof details === "string" ? details : JSON.stringify(details);
  writeLog(changesLogPath, action, [text]);
}

function attachConsoleLogger() {
  const original = {
    log: console.log.bind(console),
    warn: console.warn.bind(console),
    error: console.error.bind(console),
  };
  console.log = (...p) => { botLog("INFO", ...p); original.log(...p); };
  console.warn = (...p) => { botLog("WARN", ...p); original.warn(...p); };
  console.error = (...p) => { botLog("ERROR", ...p); original.error(...p); };
}

module.exports = {
  adminLogPath: botLogPath,
  attachConsoleLogger,
  botLog,
  botLogPath,
  changeLog,
  changesLogPath,
};