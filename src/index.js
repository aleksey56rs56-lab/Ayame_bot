const {
  ActionRowBuilder,
  AttachmentBuilder,
  ButtonBuilder,
  ButtonStyle,
  Client,
  EmbedBuilder,
  Events,
  GatewayIntentBits,
  MessageFlags,
  ModalBuilder,
  Partials,
  PermissionFlagsBits,
  TextInputBuilder,
  TextInputStyle,
  UserSelectMenuBuilder,
  ActivityType,
} = require("discord.js");

const config = require("./config");
const setupFonts = require("./font-bootstrap");

setupFonts();

const { botLog, attachConsoleLogger } = require("./logger");
const { generateBirthdayImage } = require("./birthday-image");
const { generateBirthdaysListImage } = require("./event-image");
const {
  listBirthdays, setBirthday, removeBirthday,
  syncBirthdayMembers, markBirthdayCongratulated, listDueBirthdays,
  getBirthdayChannelId, setBirthdayChannelId,
  listBirthdayMessages, addBirthdayMessage, removeBirthdayMessage,
  listBirthdayTemplates, setBirthdayTemplates, pickRandomBirthdayTemplate,
  normalizeBirthdayDate, birthdayDateText, birthdayDateParts, birthdayDaysLeft,
} = require("./storage");

attachConsoleLogger();
botLog("INFO", "Birthday bot starting.");

process.on("unhandledRejection", (reason) => {
  const text = reason?.stack || reason?.message || String(reason);
  botLog("ERROR", `Unhandled rejection: ${text}`);
  console.error("Unhandled rejection:", text);
});

process.on("uncaughtException", (error) => {
  const text = error?.stack || error?.message || String(error);
  botLog("ERROR", `Uncaught exception: ${text}`);
  console.error("Uncaught exception:", text);
});

const ids = {
  birthdaysPrevPrefix: "birthdays_prev:",
  birthdaysNextPrefix: "birthdays_next:",
  adminOverview: "bd_admin:overview",
  adminListPrefix: "bd_admin:list:",
  adminPickUser: "bd_admin:pick_user",
  adminEditPrefix: "bd_admin:edit:",
  adminModalOpen: "bd_admin:modal_open",
  adminModalSubmit: "bd_admin:modal_submit",
  adminModalSubmitPrefix: "bd_admin:modal_submit:",
  adminSync: "bd_admin:sync",
  adminSetChannel: "bd_admin:set_channel",
  adminTemplatesOpen: "bd_admin:templates_open",
  adminTemplatesSubmit: "bd_admin:templates_submit",
  adminTestGreeting: "bd_admin:test_greeting",
};

const birthdaysPageSize = 15;
const adminListPageSize = 10;

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
  ],
  partials: [Partials.Channel, Partials.Message, Partials.User],
});

function isResponsible(member) {
  if (!member) return false;
  if (member.permissions?.has(PermissionFlagsBits.ManageGuild)) return true;
  return member.roles?.cache?.has(config.responsibleRoleId) || false;
}

function setBotPresence() {
  const types = {
    PLAYING: ActivityType.Playing,
    WATCHING: ActivityType.Watching,
    LISTENING: ActivityType.Listening,
    COMPETING: ActivityType.Competing,
  };
  client.user.setPresence({
    activities: [{ name: config.activityText, type: types[config.activityType] || ActivityType.Watching }],
    status: config.onlineStatus,
  });
}

// ================== ТАБЛИЦА ==================
function birthdayCountdownText(value) {
  const days = birthdayDaysLeft(value, config.birthdayTimezone);
  if (!Number.isFinite(days)) return "";
  if (days === 0) return "сегодня";
  if (days === 1) return "завтра";
  return `через ${days} дн.`;
}

async function birthdaysImagePayload(embed, count) {
  embed.setImage("attachment://birthdays-list.png");
  try {
    const image = await generateBirthdaysListImage({ count });
    return { embeds: [embed], files: [new AttachmentBuilder(image, { name: "birthdays-list.png" })] };
  } catch (error) {
    botLog("ERROR", `Картинка таблицы: ${error.message}`);
    embed.setImage(null);
    return { embeds: [embed] };
  }
}

async function birthdaysMessagePayload(page = 0) {
  const all = listBirthdays();
  const birthdays = all.filter((b) => b.date);
  const totalPages = Math.max(1, Math.ceil(birthdays.length / birthdaysPageSize));
  const currentPage = Math.min(Math.max(page, 0), totalPages - 1);
  const start = currentPage * birthdaysPageSize;
  const pageBirthdays = birthdays.slice(start, start + birthdaysPageSize);

  if (!birthdays.length) {
    const embed = new EmbedBuilder()
      .setColor(0xf59e0b)
      .setTitle("Дни рождения")
      .setDescription("Пока никто не заполнил свой день рождения.\n\nИспользуй `/др дата:25.09` или заполни через `/админка`.")
      .setTimestamp();
    return { ...(await birthdaysImagePayload(embed, 0)), components: [] };
  }

  const rows = pageBirthdays.map((b, i) => {
    const name = b.displayName ? ` — ${b.displayName}` : "";
    const staticId = b.staticId ? ` (ID: ${b.staticId})` : "";
    const cd = birthdayCountdownText(b.date);
    const cdText = cd ? ` (${cd})` : "";
    return `**${start + i + 1}.** <@${b.userId}>${name}${staticId} — **${birthdayDateText(b.date)}**${cdText}`;
  });

  const embed = new EmbedBuilder()
    .setColor(0xf59e0b)
    .setTitle("Дни рождения")
    .setDescription(rows.join("\n"))
    .setFooter({ text: `Всего записей: ${birthdays.length} • Страница ${currentPage + 1}/${totalPages}` })
    .setTimestamp();

  const components = totalPages > 1
    ? [
        new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId(`${ids.birthdaysPrevPrefix}${currentPage}`)
            .setLabel("Назад")
            .setStyle(ButtonStyle.Secondary)
            .setDisabled(currentPage === 0),
          new ButtonBuilder()
            .setCustomId(`${ids.birthdaysNextPrefix}${currentPage}`)
            .setLabel("Вперёд")
            .setStyle(ButtonStyle.Secondary)
            .setDisabled(currentPage >= totalPages - 1)
        ),
      ]
    : [];

  return { ...(await birthdaysImagePayload(embed, birthdays.length)), components };
}

async function sendBirthdays(interaction) {
  await interaction.deferReply();
  const payload = await birthdaysMessagePayload(0);
  const reply = await interaction.editReply(payload);
  addBirthdayMessage(interaction.guildId, interaction.channelId, reply.id);
}

async function changeBirthdaysPage(interaction) {
  await interaction.deferUpdate();
  const isNext = interaction.customId.startsWith(ids.birthdaysNextPrefix);
  const prefix = isNext ? ids.birthdaysNextPrefix : ids.birthdaysPrevPrefix;
  const currentPage = Number(interaction.customId.slice(prefix.length)) || 0;
  const targetPage = isNext ? currentPage + 1 : currentPage - 1;
  await interaction.editReply(await birthdaysMessagePayload(targetPage));
}

async function refreshBirthdayMessages(guild) {
  const payload = await birthdaysMessagePayload(0);
  for (const saved of listBirthdayMessages(guild.id)) {
    const channel = await guild.channels.fetch(saved.channelId).catch(() => null);
    if (!channel?.isTextBased()) {
      removeBirthdayMessage(saved.guildId, saved.channelId, saved.messageId);
      continue;
    }
    const message = await channel.messages.fetch(saved.messageId).catch(() => null);
    if (!message) {
      removeBirthdayMessage(saved.guildId, saved.channelId, saved.messageId);
      continue;
    }
    await message.edit(payload).catch(() => null);
  }
}

// ================== ПОЗДРАВЛЕНИЕ ==================
async function sendBirthdayGreeting(channel, birthday) {
  const template = pickRandomBirthdayTemplate();
  const content = template
    .replaceAll("{user}", `<@${birthday.userId}>`)
    .replaceAll("{name}", birthday.displayName || `<@${birthday.userId}>`)
    .replaceAll("{date}", birthday.date ? birthdayDateText(birthday.date) : "");

  let image = null;
  try {
    image = await generateBirthdayImage({ displayName: birthday.displayName || content });
  } catch (error) {
    botLog("ERROR", `Картинка поздравления: ${error.message}`);
  }

  const embed = new EmbedBuilder()
    .setColor(0xf59e0b)
    .setTitle("С днём рождения!")
    .setDescription(content)
    .setImage(image ? "attachment://birthday.png" : null)
    .setTimestamp();

  await channel.send({
    content: `<@${birthday.userId}>`,
    embeds: [embed],
    ...(image ? { files: [new AttachmentBuilder(image, { name: "birthday.png" })] } : {}),
    allowedMentions: { users: [birthday.userId] },
  });
}

// ================== /др ==================
async function handleBirthdaySetCommand(interaction) {
  const hasRole = interaction.member.roles.cache.has(config.familyRoleId);
  if (!hasRole && !isResponsible(interaction.member)) {
    await interaction.reply({ content: "Команда только для участников семьи.", flags: MessageFlags.Ephemeral });
    return;
  }

  const rawDate = interaction.options.getString("дата", true).trim();
  const normalized = normalizeBirthdayDate(rawDate);
  if (!normalized) {
    await interaction.reply({ content: "Неверный формат. Используй `ДД.ММ`, например `25.09`.", flags: MessageFlags.Ephemeral });
    return;
  }

  const saved = setBirthday(interaction.user.id, {
    displayName: interaction.member.displayName || interaction.user.username,
    date: normalized,
  });

  if (!saved?.date) {
    botLog("ERROR", `Не удалось сохранить дату для ${interaction.user.id} (ввод: ${rawDate})`);
    await interaction.reply({
      content: "Не смог сохранить дату. Попробуй ещё раз или напиши ответственному.",
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  await interaction.reply({
    content: `✅ Твой день рождения (${birthdayDateText(saved.date)}) сохранён!`,
    flags: MessageFlags.Ephemeral,
  });

  refreshBirthdayMessages(interaction.guild).catch(() => null);
}

// ================== /тест-др ==================
async function handleTestBirthdayCommand(interaction) {
  if (!isResponsible(interaction.member)) {
    await interaction.reply({ content: "Команда только для ответственных.", flags: MessageFlags.Ephemeral });
    return;
  }

  const targetUser = interaction.options.getUser("участник");
  const channelId = getBirthdayChannelId();

  if (!channelId) {
    await interaction.reply({
      content: "Канал поздравлений не задан. Открой `/админка` → «Канал поздравлений» и укажи ID канала.",
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  const channel = await interaction.guild.channels.fetch(channelId).catch(() => null);
  if (!channel?.isTextBased()) {
    await interaction.reply({
      content: `Канал \`${channelId}\` недоступен. Проверь ID и права бота.`,
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  const user = targetUser || interaction.user;
  const fromBase = listBirthdays().find((b) => b.userId === user.id);
  const displayName = fromBase?.displayName || user.displayName || user.username;
  const date = fromBase?.date || "";
  const birthday = { userId: user.id, displayName, date };

  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  try {
    await sendBirthdayGreeting(channel, birthday);
    await interaction.editReply(`✅ Тестовое поздравление отправлено в <#${channelId}>.`);
  } catch (error) {
    botLog("ERROR", `Тест поздравления: ${error.stack || error.message}`);
    await interaction.editReply(`❌ Не удалось отправить: ${error.message}`);
  }
}

// ================== АДМИНКА ==================
function adminOverviewEmbed() {
  const total = listBirthdays().length;
  const filled = listBirthdays().filter((b) => b.date).length;
  const empty = total - filled;
  const ch = getBirthdayChannelId();
  const templatesCount = listBirthdayTemplates().length;

  return new EmbedBuilder()
    .setColor(0x8b5cf6)
    .setTitle("Админка дней рождения")
    .setDescription("Управление списком и настройками.")
    .addFields(
      { name: "Всего записей", value: String(total), inline: true },
      { name: "С датой", value: String(filled), inline: true },
      { name: "Без даты", value: String(empty), inline: true },
      { name: "Канал поздравлений", value: ch ? `<#${ch}>` : "не задан", inline: false },
      { name: "Таблица ДР", value: "Постится командой `/день-рождения` в любом канале", inline: false },
      { name: "Текстов поздравлений", value: String(templatesCount), inline: true },
    )
    .setFooter({ text: "Кнопки ниже" })
    .setTimestamp();
}

function adminOverviewComponents() {
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`${ids.adminListPrefix}0`).setLabel("Список").setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId(ids.adminSync).setLabel("Синхронизировать").setStyle(ButtonStyle.Secondary)
    ),
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(ids.adminModalOpen).setLabel("Заполнить вручную").setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId(ids.adminPickUser).setLabel("Выбрать участника").setStyle(ButtonStyle.Success)
    ),
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(ids.adminSetChannel).setLabel("Канал поздравлений").setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId(ids.adminTemplatesOpen).setLabel("Тексты поздравлений").setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId(ids.adminTestGreeting).setLabel("Тест поздравления").setStyle(ButtonStyle.Secondary)
    ),
  ];
}

function adminListEmbed(page = 0) {
  const all = listBirthdays();
  const totalPages = Math.max(1, Math.ceil(all.length / adminListPageSize));
  const currentPage = Math.min(Math.max(page, 0), totalPages - 1);
  const start = currentPage * adminListPageSize;
  const pageItems = all.slice(start, start + adminListPageSize);

  if (!all.length) {
    return new EmbedBuilder()
      .setColor(0x8b5cf6)
      .setTitle("Список участников")
      .setDescription("Пусто. Никого ещё нет в таблице.")
      .setFooter({ text: "Страница 1/1" })
      .setTimestamp();
  }

  const rows = pageItems.map((b, i) => {
    const num = start + i + 1;
    const name = b.displayName || `<@${b.userId}>`;
    const date = b.date ? birthdayDateText(b.date) : "дата не указана";
    const sid = b.staticId ? ` • ID: ${b.staticId}` : "";
    return `**${num}.** ${name} — **${date}**${sid}\n<@${b.userId}>`;
  });

  return new EmbedBuilder()
    .setColor(0x8b5cf6)
    .setTitle("Список участников")
    .setDescription(rows.join("\n\n"))
    .setFooter({ text: `Всего: ${all.length} • Страница ${currentPage + 1}/${totalPages}` })
    .setTimestamp();
}

function adminListComponents(page = 0) {
  const all = listBirthdays();
  const totalPages = Math.max(1, Math.ceil(all.length / adminListPageSize));
  const currentPage = Math.min(Math.max(page, 0), totalPages - 1);

  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`${ids.adminListPrefix}${Math.max(0, currentPage - 1)}`)
        .setLabel("Назад")
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(currentPage === 0),
      new ButtonBuilder()
        .setCustomId(`${ids.adminListPrefix}${Math.min(totalPages - 1, currentPage + 1)}`)
        .setLabel("Дальше")
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(currentPage >= totalPages - 1),
      new ButtonBuilder()
        .setCustomId(ids.adminOverview)
        .setLabel("Назад в админку")
        .setStyle(ButtonStyle.Secondary)
    ),
  ];
}

function adminUserSelectRow() {
  return [
    new ActionRowBuilder().addComponents(
      new UserSelectMenuBuilder()
        .setCustomId(ids.adminPickUser + ":select")
        .setPlaceholder("Выбери участника Discord")
        .setMinValues(1)
        .setMaxValues(1)
    ),
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(ids.adminOverview).setLabel("Назад").setStyle(ButtonStyle.Secondary)
    ),
  ];
}

function adminUserEditButtons(userId) {
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`${ids.adminEditPrefix}${userId}`)
        .setLabel("Изменить")
        .setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId(ids.adminOverview).setLabel("Назад").setStyle(ButtonStyle.Secondary)
    ),
  ];
}

function birthdayModal(userIdValue = "") {
  const cleanUserId = String(userIdValue || "").trim();
  const existing = cleanUserId ? listBirthdays().find((b) => b.userId === cleanUserId) : null;

  const modal = new ModalBuilder()
    .setCustomId(cleanUserId ? `${ids.adminModalSubmitPrefix}${cleanUserId}` : ids.adminModalSubmit)
    .setTitle(cleanUserId ? `Профиль ${cleanUserId.slice(-6)}` : "Профиль участника");

  const userIdInput = new TextInputBuilder()
    .setCustomId("userId")
    .setLabel("Discord ID или упоминание")
    .setStyle(TextInputStyle.Short)
    .setMinLength(5)
    .setMaxLength(80)
    .setRequired(true);
  if (cleanUserId) userIdInput.setValue(cleanUserId);

  const displayNameInput = new TextInputBuilder()
    .setCustomId("displayName")
    .setLabel("Ник для таблицы")
    .setStyle(TextInputStyle.Short)
    .setMaxLength(80)
    .setRequired(false);
  if (existing?.displayName) displayNameInput.setValue(existing.displayName);

  const staticIdInput = new TextInputBuilder()
    .setCustomId("staticId")
    .setLabel("Статический ID из игры")
    .setStyle(TextInputStyle.Short)
    .setMaxLength(30)
    .setRequired(false);
  if (existing?.staticId) staticIdInput.setValue(existing.staticId);

  const dateInput = new TextInputBuilder()
    .setCustomId("birthdayDateValue")
    .setLabel("Дата ДР, формат ДД.ММ (например 25.09)")
    .setStyle(TextInputStyle.Short)
    .setMaxLength(10)
    .setRequired(false);
  if (existing?.date) dateInput.setValue(birthdayDateText(existing.date));

  return modal.addComponents(
    new ActionRowBuilder().addComponents(userIdInput),
    new ActionRowBuilder().addComponents(displayNameInput),
    new ActionRowBuilder().addComponents(staticIdInput),
    new ActionRowBuilder().addComponents(dateInput)
  );
}

function templatesModal() {
  const current = listBirthdayTemplates().join("\n---\n");

  const modal = new ModalBuilder()
    .setCustomId(ids.adminTemplatesSubmit)
    .setTitle("Тексты поздравлений");

  const input = new TextInputBuilder()
    .setCustomId("templates")
    .setLabel("Каждый вариант через ---")
    .setStyle(TextInputStyle.Paragraph)
    .setMinLength(5)
    .setMaxLength(4000)
    .setRequired(true)
    .setValue(current.slice(0, 4000));

  return modal.addComponents(new ActionRowBuilder().addComponents(input));
}

function channelModal() {
  const modal = new ModalBuilder()
    .setCustomId(ids.adminSetChannel + ":submit")
    .setTitle("Канал для поздравлений");

  const input = new TextInputBuilder()
    .setCustomId("channelId")
    .setLabel("ID канала для поздравлений")
    .setStyle(TextInputStyle.Short)
    .setMinLength(15)
    .setMaxLength(25)
    .setRequired(true);
  const current = getBirthdayChannelId();
  if (current) input.setValue(current);

  return modal.addComponents(new ActionRowBuilder().addComponents(input));
}

function normalizeUserIdInput(value) {
  const text = String(value || "").trim();
  const mention = text.match(/^<@!?(\d{16,25})>$/);
  if (mention) return mention[1];
  const id = text.match(/\d{16,25}/);
  return id ? id[0] : "";
}

// ================== АВТОПОЗДРАВЛЕНИЯ ==================
async function checkBirthdays() {
  const today = birthdayDateParts(new Date(), config.birthdayTimezone);
  const due = listDueBirthdays(today.key, today.year);
  if (!due.length) return;

  const guild = await client.guilds.fetch(config.guildId).catch(() => null);
  if (!guild) return;

  const channelId = getBirthdayChannelId();
  if (!channelId) {
    botLog("WARN", "Канал для поздравлений не задан.");
    return;
  }

  const channel = await guild.channels.fetch(channelId).catch(() => null);
  if (!channel?.isTextBased()) {
    botLog("WARN", `Канал ${channelId} недоступен.`);
    return;
  }

  for (const birthday of due) {
    try {
      await sendBirthdayGreeting(channel, birthday);
      markBirthdayCongratulated(birthday.userId, today.year);
      botLog("INFO", `Поздравление отправлено для ${birthday.userId}`);
    } catch (error) {
      botLog("ERROR", `Поздравление для ${birthday.userId}: ${error.message}`);
    }
  }
}

function scheduleBirthdayChecks() {
  checkBirthdays().catch((error) => botLog("ERROR", error.stack || error.message));
  setInterval(() => checkBirthdays().catch((error) => botLog("ERROR", error.stack || error.message)), 60 * 60 * 1000);
}

async function syncBirthdayMembersFromGuild(guild) {
  const role = await guild.roles.fetch(config.familyRoleId).catch(() => null);
  if (!role) {
    botLog("WARN", `Роль ${config.familyRoleId} не найдена.`);
    return;
  }
  await guild.members.fetch().catch(() => null);

  const members = [...role.members.values()]
    .filter((m) => !m.user.bot)
    .map((m) => ({ userId: m.id, displayName: m.displayName }));

  syncBirthdayMembers(members);
  botLog("INFO", `Синхронизировано участников: ${members.length}`);
}

// ================== READY ==================
client.once(Events.ClientReady, async (readyClient) => {
  console.log(`Logged in as ${readyClient.user.tag}`);
  setBotPresence();

  const guild = readyClient.guilds.cache.get(config.guildId)
    || await readyClient.guilds.fetch(config.guildId).catch(() => null);

  if (guild) {
    await syncBirthdayMembersFromGuild(guild).catch(() => null);
    await refreshBirthdayMessages(guild).catch(() => null);
  }

  scheduleBirthdayChecks();
});

// ================== EVENTS ==================
client.on(Events.GuildMemberUpdate, async (oldMember, newMember) => {
  try {
    const had = oldMember.roles.cache.has(config.familyRoleId);
    const has = newMember.roles.cache.has(config.familyRoleId);
    if (had === has) return;

    if (has) {
      // дату НЕ передаём, чтобы не затереть существующую
      setBirthday(newMember.id, {
        displayName: newMember.displayName,
      });
    } else {
      removeBirthday(newMember.id);
    }

    refreshBirthdayMessages(newMember.guild).catch(() => null);
  } catch (error) {
    botLog("ERROR", `GuildMemberUpdate: ${error.stack || error.message}`);
  }
});

// ================== INTERACTIONS ==================
client.on(Events.InteractionCreate, async (interaction) => {
  try {
    // ==== Команды ====
    if (interaction.isChatInputCommand()) {
      if (interaction.commandName === "др") return handleBirthdaySetCommand(interaction);
      if (interaction.commandName === "день-рождения") return sendBirthdays(interaction);
      if (interaction.commandName === "тест-др") return handleTestBirthdayCommand(interaction);

      if (interaction.commandName === "админка") {
        if (!isResponsible(interaction.member)) {
          return interaction.reply({ content: "Эта команда доступна только ответственным.", flags: MessageFlags.Ephemeral });
        }
        return interaction.reply({
          embeds: [adminOverviewEmbed()],
          components: adminOverviewComponents(),
          flags: MessageFlags.Ephemeral,
        });
      }
    }

    // ==== Кнопки таблицы ====
    if (interaction.isButton()) {
      const id = interaction.customId;
      if (id.startsWith(ids.birthdaysPrevPrefix) || id.startsWith(ids.birthdaysNextPrefix)) {
        return changeBirthdaysPage(interaction);
      }
    }

    // ==== Проверка прав для админки ====
    if (interaction.customId && interaction.customId.startsWith("bd_admin")) {
      if (!isResponsible(interaction.member)) {
        return interaction.reply({ content: "Только для ответственных.", flags: MessageFlags.Ephemeral });
      }
    }

    // ==== Кнопки админки ====
    if (interaction.isButton()) {
      const id = interaction.customId;

      if (id === ids.adminOverview) {
        return interaction.update({
          embeds: [adminOverviewEmbed()],
          components: adminOverviewComponents(),
        });
      }

      if (id.startsWith(ids.adminListPrefix)) {
        const page = Number(id.slice(ids.adminListPrefix.length)) || 0;
        return interaction.update({
          embeds: [adminListEmbed(page)],
          components: adminListComponents(page),
        });
      }

      if (id === ids.adminPickUser) {
        return interaction.update({
          embeds: [new EmbedBuilder().setColor(0x8b5cf6).setTitle("Выбор участника").setDescription("Выбери человека ниже.").setTimestamp()],
          components: adminUserSelectRow(),
        });
      }

      if (id === ids.adminSync) {
        await interaction.deferUpdate();
        const guild = interaction.guild;
        await syncBirthdayMembersFromGuild(guild);
        await refreshBirthdayMessages(guild).catch(() => null);
        return interaction.editReply({
          embeds: [adminOverviewEmbed().setFooter({ text: "Синхронизация выполнена." })],
          components: adminOverviewComponents(),
        });
      }

      if (id === ids.adminTestGreeting) {
        const channelId = getBirthdayChannelId();
        if (!channelId) {
          return interaction.reply({
            content: "Сначала укажи канал поздравлений через кнопку «Канал поздравлений».",
            flags: MessageFlags.Ephemeral,
          });
        }
        const channel = await interaction.guild.channels.fetch(channelId).catch(() => null);
        if (!channel?.isTextBased()) {
          return interaction.reply({ content: `Канал \`${channelId}\` недоступен.`, flags: MessageFlags.Ephemeral });
        }

        await interaction.deferReply({ flags: MessageFlags.Ephemeral });
        try {
          const fromBase = listBirthdays().find((b) => b.userId === interaction.user.id);
          await sendBirthdayGreeting(channel, {
            userId: interaction.user.id,
            displayName: fromBase?.displayName || interaction.member.displayName || interaction.user.username,
            date: fromBase?.date || "",
          });
          await interaction.editReply(`✅ Тестовое поздравление отправлено в <#${channelId}>.`);
        } catch (error) {
          botLog("ERROR", `Тест поздравления (кнопка): ${error.stack || error.message}`);
          await interaction.editReply(`❌ Не удалось отправить: ${error.message}`);
        }
        return;
      }

      if (id === ids.adminModalOpen) {
        return interaction.showModal(birthdayModal());
      }

      if (id.startsWith(ids.adminEditPrefix)) {
        const userId = id.slice(ids.adminEditPrefix.length);
        return interaction.showModal(birthdayModal(userId));
      }

      if (id === ids.adminSetChannel) {
        return interaction.showModal(channelModal());
      }

      if (id === ids.adminTemplatesOpen) {
        return interaction.showModal(templatesModal());
      }
    }

    // ==== User Select ====
    if (interaction.isUserSelectMenu() && interaction.customId === ids.adminPickUser + ":select") {
      const userId = interaction.values[0];
      return interaction.update({
        embeds: [
          new EmbedBuilder()
            .setColor(0x8b5cf6)
            .setTitle("Проверь участника")
            .setDescription(`Выбран: <@${userId}>\nID: \`${userId}\``)
            .setTimestamp(),
        ],
        components: adminUserEditButtons(userId),
        allowedMentions: { users: [userId], roles: [], parse: [] },
      });
    }

    // ==== Модалки ====
    if (interaction.isModalSubmit()) {
      const id = interaction.customId;

      // ---- Сохранение профиля ----
      if (id === ids.adminModalSubmit || id.startsWith(ids.adminModalSubmitPrefix)) {
        const customUserId = id.startsWith(ids.adminModalSubmitPrefix)
          ? id.slice(ids.adminModalSubmitPrefix.length)
          : "";

        const rawUserId = interaction.fields.getTextInputValue("userId");
        const rawDisplayName = interaction.fields.getTextInputValue("displayName");
        const rawStaticId = interaction.fields.getTextInputValue("staticId");

        let rawDate = "";
        try {
          rawDate = interaction.fields.getTextInputValue("birthdayDateValue");
        } catch (e) {
          try { rawDate = interaction.fields.getTextInputValue("date"); } catch {}
        }

        const userId = normalizeUserIdInput(customUserId) || normalizeUserIdInput(rawUserId);
        if (!userId) {
          return interaction.reply({ content: "Не понял ID участника.", flags: MessageFlags.Ephemeral });
        }

        const displayName = String(rawDisplayName || "").trim();
        const staticId = String(rawStaticId || "").trim();
        const dateTrimmed = String(rawDate || "").trim();
        const date = dateTrimmed ? normalizeBirthdayDate(dateTrimmed) : "";

        if (dateTrimmed && !date) {
          return interaction.reply({
            content: `Дата не в формате ДД.ММ. Ты ввёл: \`${dateTrimmed}\`. Пример: \`25.09\`.`,
            flags: MessageFlags.Ephemeral,
          });
        }

        // ==== ФИНАЛЬНАЯ ЛОГИКА ====
        // Передаём в setBirthday только те поля, что реально нужно обновить.
        // Пустые поля не передаём — значит старое значение сохранится.
        const patch = {};
        if (displayName) patch.displayName = displayName;
        if (staticId) patch.staticId = staticId;
        if (date) patch.date = date;

        // Если вообще ничего не передано — ругаемся
        if (Object.keys(patch).length === 0) {
          return interaction.reply({
            content: "Ты не ввёл ни одного значения. Заполни хотя бы одно поле.",
            flags: MessageFlags.Ephemeral,
          });
        }

        const updated = setBirthday(userId, patch);

        // В ответе — данные ИЗ БАЗЫ (после сохранения)
        const finalDate = updated.date ? birthdayDateText(updated.date) : "не указана";

        await interaction.reply({
          content: [
            `✅ Данные <@${userId}> сохранены.`,
            `Ник: **${updated.displayName || "не указан"}**`,
            `Статик: **${updated.staticId || "не указан"}**`,
            `Дата: **${finalDate}**`,
          ].join("\n"),
          allowedMentions: { users: [userId], roles: [], parse: [] },
          components: [
            new ActionRowBuilder().addComponents(
              new ButtonBuilder().setCustomId(`${ids.adminEditPrefix}${userId}`).setLabel("Изменить этого же").setStyle(ButtonStyle.Primary),
              new ButtonBuilder().setCustomId(ids.adminOverview).setLabel("Назад в админку").setStyle(ButtonStyle.Secondary)
            ),
          ],
          flags: MessageFlags.Ephemeral,
        });

        refreshBirthdayMessages(interaction.guild).catch(() => null);
        return;
      }

      // ---- Тексты поздравлений ----
      if (id === ids.adminTemplatesSubmit) {
        const raw = interaction.fields.getTextInputValue("templates");
        const templates = raw.split(/\r?\n---\r?\n/g).map((t) => t.trim()).filter(Boolean);
        if (!templates.length) {
          return interaction.reply({ content: "Нужен хотя бы один вариант.", flags: MessageFlags.Ephemeral });
        }
        setBirthdayTemplates(templates);
        return interaction.reply({
          content: `✅ Сохранено вариантов поздравлений: **${templates.length}**.`,
          flags: MessageFlags.Ephemeral,
        });
      }

      // ---- Канал ----
      if (id === ids.adminSetChannel + ":submit") {
        const channelId = interaction.fields.getTextInputValue("channelId").trim();
        const channel = await interaction.guild.channels.fetch(channelId).catch(() => null);
        if (!channel?.isTextBased()) {
          return interaction.reply({ content: "Не нашёл такой текстовый канал.", flags: MessageFlags.Ephemeral });
        }
        setBirthdayChannelId(channelId);
        return interaction.reply({
          content: `✅ Канал поздравлений сохранён: <#${channelId}>.`,
          flags: MessageFlags.Ephemeral,
        });
      }
    }
  } catch (error) {
    botLog("ERROR", `Interaction: ${error.stack || error.message}`);
    if (interaction.isRepliable() && !interaction.replied && !interaction.deferred) {
      await interaction.reply({ content: "Ошибка. Смотри логи бота.", flags: MessageFlags.Ephemeral }).catch(() => null);
    }
  }
});

client.login(config.token);
