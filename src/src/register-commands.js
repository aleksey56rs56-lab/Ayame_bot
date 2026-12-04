const { REST, Routes, SlashCommandBuilder } = require("discord.js");
const config = require("./config");

const commands = [
  new SlashCommandBuilder()
    .setName("др")
    .setDescription("Установить или обновить свою дату рождения")
    .addStringOption((o) =>
      o.setName("дата").setDescription("Формат ДД.ММ, например 25.09").setRequired(true).setMaxLength(10)
    )
    .setDMPermission(false)
    .toJSON(),

  new SlashCommandBuilder()
    .setName("день-рождения")
    .setDescription("Показать таблицу дней рождения")
    .setDMPermission(false)
    .toJSON(),

  new SlashCommandBuilder()
    .setName("админка")
    .setDescription("Открыть админку дней рождения")
    .setDMPermission(false)
    .toJSON(),

  new SlashCommandBuilder()
    .setName("тест-др")
    .setDescription("Ответственным: отправить тестовое поздравление в канал поздравлений")
    .addUserOption((o) =>
      o.setName("участник").setDescription("Кого показать в тесте. Если не выбрать — используется сам автор")
    )
    .setDMPermission(false)
    .toJSON(),
];

async function main() {
  const rest = new REST({ version: "10" }).setToken(config.token);
  if (config.commandScope === "guild") {
    await rest.put(Routes.applicationCommands(config.clientId), { body: [] });
    await rest.put(Routes.applicationGuildCommands(config.clientId, config.guildId), { body: commands });
    console.log("Guild commands registered.");
  } else {
    await rest.put(Routes.applicationCommands(config.clientId), { body: commands });
    console.log("Global commands registered.");
  }
}

main().catch((err) => { console.error(err); process.exit(1); });