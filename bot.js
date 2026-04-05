const { Client, GatewayIntentBits, Partials, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle, InteractionType } = require('discord.js');
const fs = require('fs');
const path = require('path');
const express = require('express');

// ====== НАСТРОЙКИ ======
const TOKEN = process.env.DISCORD_TOKEN;
const ROLE_ID = "1490044258395226415"; // роль, открывающая каналы
const LOG_CHANNEL_ID = "1490070215617282340";
const INSTRUCTION_USER_ID = "673591634440617985"; // пользователь, чьи сообщения не чистятся
const VERIFY_CHANNEL_ID = "1490070948991471656";

const NAMES_FILE = path.join(__dirname, 'allowed_names.txt'); // файл с разрешёнными именами
// ========================

if (!TOKEN) {
    console.error("Ошибка: переменная окружения DISCORD_TOKEN не задана!");
    process.exit(1);
}

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent
    ]
});

// ===== Загрузка имён из файла =====
let allowedNames = [];
try {
    const data = fs.readFileSync(NAMES_FILE, 'utf-8');
    allowedNames = data.split(/\r?\n/).map(n => n.trim().toLowerCase().replace(/ё/g,'е')).filter(Boolean);
    console.log(`Загружено ${allowedNames.length} имён`);
} catch (err) {
    console.log("Ошибка при чтении файла allowed_names.txt:", err);
}

// ===== Бот готов =====
client.once('clientReady', async () => {
    console.log(`Бот запущен как ${client.user.tag}`);

    // Создаём кнопку в канале верификации
    const channel = await client.channels.fetch(VERIFY_CHANNEL_ID);
    const row = new ActionRowBuilder()
        .addComponents(
            new ButtonBuilder()
                .setCustomId('verify_button')
                .setLabel('Верифицироваться')
                .setStyle(ButtonStyle.Primary)
        );

    // Отправляем сообщение с кнопкой (можно сделать только один раз)
    channel.send({ content: 'Нажми кнопку чтобы пройти верификацию:', components: [row] });
});

// ===== Обработка нажатий и модальных окон =====
client.on('interactionCreate', async interaction => {
    if (interaction.isButton() && interaction.customId === 'verify_button') {
        // создаём модальное окно
        const modal = new ModalBuilder()
            .setCustomId('verify_modal')
            .setTitle('Верификация');

        const input = new TextInputBuilder()
            .setCustomId('name_input')
            .setLabel("Введите своё имя")
            .setStyle(TextInputStyle.Short)
            .setRequired(true);

        const row = new ActionRowBuilder().addComponents(input);
        modal.addComponents(row);

        await interaction.showModal(modal);
    }

    if (interaction.type === InteractionType.ModalSubmit && interaction.customId === 'verify_modal') {
        let name = interaction.fields.getTextInputValue('name_input').trim().toLowerCase().replace(/ё/g,'е');

        const member = interaction.member;

        // проверка, есть ли уже роль
        const hasRole = member.roles.cache.has(ROLE_ID);
        if (hasRole) {
            return interaction.reply({ content: 'Вы уже верифицированы', ephemeral: true });
        }

        // логируем
        const logChannel = await client.channels.fetch(LOG_CHANNEL_ID);
        if (logChannel) {
            logChannel.send(`USER: ${interaction.user.tag} | ID: ${member.id} | NAME: ${name}`);
        }

        // проверка имени
        if (allowedNames.includes(name)) {
            try {
                const role = member.guild.roles.cache.get(ROLE_ID);
                await member.roles.add(role);
                await member.setNickname(name);

                await interaction.reply({ content: 'Верификация пройдена!', ephemeral: true });
            } catch (err) {
                // ошибка не показываем
                console.log("Ошибка выдачи роли или смены ника:", err);
            }
        } else {
            await interaction.reply({ content: 'Имя не распознано. Попробуйте снова.', ephemeral: true });
        }
    }
});

// ===== Очистка сообщений в канале =====
client.on('messageCreate', async message => {
    if (message.channel.id !== VERIFY_CHANNEL_ID) return;
    if (message.author.bot) return;

    // сохраняем только инструкции и !verify (старую команду)
    if (message.author.id === INSTRUCTION_USER_ID || message.content.startsWith('!verify')) return;

    try {
        await message.delete();
    } catch (err) {}
});

client.login(TOKEN);

// ===== Веб-сервер для UptimeRobot =====
const app = express();

app.get('/', (req, res) => res.send('Bot is running'));
const listener = app.listen(process.env.PORT || 3000, () => {
    console.log('Web server is running');
});
