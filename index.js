require('dotenv').config();
const { Client, GatewayIntentBits, REST, Routes } = require('discord.js');
const { Player } = require('discord-player');
const { DefaultExtractors } = require('@discord-player/extractor');

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildVoiceStates,
        GatewayIntentBits.GuildMessages,
    ],
});

const player = new Player(client);

// Correct way to load extractors
(async () => {
    await player.extractors.loadMulti(DefaultExtractors);
    console.log('✅ Extractors loaded');
})();

client.player = player;

const TOKEN = process.env.DISCORD_TOKEN;

const commands = [
    {
        name: 'play',
        description: 'Play a song from YouTube',
        options: [{
            name: 'query',
            description: 'Song name or URL',
            type: 3,
            required: true,
            autocomplete: true,
        }],
    },
    { name: 'pause', description: 'Pause the music' },
    { name: 'resume', description: 'Resume the music' },
    { name: 'skip', description: 'Skip the current song' },
    { name: 'stop', description: 'Stop and clear queue' },
    { name: 'autoplay', description: 'Toggle autoplay' },
];

const rest = new REST({ version: '10' }).setToken(TOKEN);

(async () => {
    try {
        await rest.put(Routes.applicationCommands(process.env.CLIENT_ID), { body: commands });
        console.log('Commands registered');
    } catch (error) {
        console.error(error);
    }
})();

client.once('ready', () => {
    console.log(`✅ ${client.user.tag} is online!`);
});

client.on('interactionCreate', async (interaction) => {
    if (!interaction.isCommand() && !interaction.isAutocomplete()) return;

    if (interaction.isAutocomplete()) {
        if (interaction.commandName === 'play') {
            const query = interaction.options.getString('query');
            if (!query) return interaction.respond([]);
            const results = await player.search(query);
            const tracks = results.tracks.slice(0, 5);
            return interaction.respond(
                tracks.map(t => ({ name: `${t.title} - ${t.author}`, value: t.url }))
            );
        }
        return;
    }

    const { commandName } = interaction;
    const queue = player.nodes.get(interaction.guildId);

    if (commandName === 'play') {
        if (!interaction.member.voice.channelId) {
            return interaction.reply({ content: 'Join a voice channel first!', ephemeral: true });
        }
        const query = interaction.options.getString('query');
        await interaction.deferReply();
        try {
            const { track } = await player.play(interaction.member.voice.channel, query, {
                nodeOptions: { metadata: interaction, leaveOnEmpty: true, leaveOnEnd: true }
            });
            return interaction.followUp(`🎵 Added **${track.title}** to queue`);
        } catch (e) {
            return interaction.followUp(`Error: ${e.message}`);
        }
    }

    if (commandName === 'pause') {
        if (!queue) return interaction.reply('Nothing playing');
        queue.node.setPaused(true);
        return interaction.reply('⏸ Paused');
    }

    if (commandName === 'resume') {
        if (!queue) return interaction.reply('Nothing playing');
        queue.node.setPaused(false);
        return interaction.reply('▶ Resumed');
    }

    if (commandName === 'skip') {
        if (!queue) return interaction.reply('Nothing playing');
        queue.node.skip();
        return interaction.reply('⏭ Skipped');
    }

    if (commandName === 'stop') {
        if (!queue) return interaction.reply('Nothing playing');
        queue.delete();
        return interaction.reply('⏹ Stopped');
    }

    if (commandName === 'autoplay') {
        if (!queue) return interaction.reply('Nothing playing');
        const autoplay = queue.repeatMode !== 3;
        queue.setRepeatMode(autoplay ? 3 : 0);
        return interaction.reply(`Autoplay is now ${autoplay ? 'ON' : 'OFF'}`);
    }
});

client.login(TOKEN);