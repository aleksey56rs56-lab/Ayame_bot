const path = require("node:path");
const dotenv = require("dotenv");

require("./font-bootstrap")();

dotenv.config({ path: path.join(__dirname, "..", ".env") });

function required(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required env value: ${name}`);
  return value;
}

module.exports = {
  token: required("DISCORD_TOKEN"),
  clientId: required("CLIENT_ID"),
  guildId: required("GUILD_ID"),
  responsibleRoleId: required("RESPONSIBLE_ROLE_ID"),
  familyRoleId: required("FAMILY_ROLE_ID"),

  birthdayTimezone: process.env.BIRTHDAY_TIMEZONE || "Europe/Moscow",

  activityText: process.env.BOT_ACTIVITY_TEXT || "🎂 Дни рождения Ayme",
  activityType: (process.env.BOT_ACTIVITY_TYPE || "WATCHING").toUpperCase(),
  onlineStatus: process.env.BOT_ONLINE_STATUS || "online",
  commandScope: (process.env.COMMAND_SCOPE || "guild").toLowerCase(),
};
