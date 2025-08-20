require('dotenv').config();
const fs = require('fs');
const path = require('path');
const express = require('express');
const { Client, GatewayIntentBits, Collection, REST, Routes } = require('discord.js');

console.log('⚡ Iniciando bot...');

const TOKEN = process.env.TOKEN;
const CLIENT_ID = process.env.CLIENT_ID;

if (!TOKEN || !CLIENT_ID) {
  console.error("❌ TOKEN o CLIENT_ID faltante en Secrets!");
  process.exit(1);
}

// -----------------------------
// Servidor Express Replit-friendly
// -----------------------------
const app = express();
const PORT = process.env.PORT || 3000;

if (!global.serverInstance) {
  global.serverInstance = app.listen(PORT, () => {
    console.log(`🌐 Servidor activo en puerto ${PORT}`);
  });

  global.serverInstance.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.warn(`⚠️ Puerto ${PORT} ya en uso. Usando la instancia existente.`);
    } else {
      console.error(err);
    }
  });
} else {
  console.log('⚠️ Servidor Express ya está corriendo. No se crea otro.');
}

app.get('/', (req, res) => res.send('✅ Bot online'));

// -----------------------------
// Discord Client
// -----------------------------
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMembers
  ]
});

// Colecciones para comandos
client.commands = new Collection();
client.interacciones = new Collection();

// -----------------------------
// Cargar prefijos
// -----------------------------
const prefixesPath = path.join(__dirname, 'prefixes.json');
let prefixes = {};
if (fs.existsSync(prefixesPath)) {
  try {
    prefixes = JSON.parse(fs.readFileSync(prefixesPath));
  } catch (err) {
    console.error('❌ Error leyendo prefixes.json:', err);
  }
}

// -----------------------------
// Cargar comandos
// -----------------------------
const commandsPath = path.join(__dirname, 'commands');
if (fs.existsSync(commandsPath)) {
  const commandFiles = fs.readdirSync(commandsPath).filter(file => file.endsWith('.js'));
  for (const file of commandFiles) {
    try {
      const command = require(path.join(commandsPath, file));
      client.commands.set(command.name, command);
    } catch (err) {
      console.error(`❌ Error cargando comando ${file}:`, err);
    }
  }
}

// -----------------------------
// Cargar interacciones
// -----------------------------
const interaccionesPath = path.join(__dirname, 'interacciones');
if (fs.existsSync(interaccionesPath)) {
  const interaccionesFiles = fs.readdirSync(interaccionesPath).filter(file => file.endsWith('.js'));
  for (const file of interaccionesFiles) {
    try {
      const interaccion = require(path.join(interaccionesPath, file));
      client.interacciones.set(interaccion.name, interaccion);
    } catch (err) {
      console.error(`❌ Error cargando interacción ${file}:`, err);
    }
  }
}

// -----------------------------
// Registrar slash commands
// -----------------------------
const rest = new REST({ version: '10' }).setToken(TOKEN);

async function registerSlashCommands() {
  try {
    const slashCommands = [];

    client.commands.forEach(cmd => {
      slashCommands.push({
        name: cmd.name,
        description: cmd.description,
        options: cmd.options || []
      });
    });

    client.interacciones.forEach(inter => {
      slashCommands.push({
        name: inter.name,
        description: inter.description,
        options: inter.options || []
      });
    });

    console.log('📌 Registrando comandos slash...');
    await rest.put(
      Routes.applicationCommands(CLIENT_ID),
      { body: slashCommands }
    );
    console.log('✅ Slash commands registrados.');
  } catch (error) {
    console.error('❌ Error al registrar slash commands:', error);
  }
}

// -----------------------------
// Eventos del bot
// -----------------------------
client.once('ready', () => {
  console.log(`🤖 ${client.user.tag} está en línea!`);
  registerSlashCommands();
});

// Listener para mensajes con prefijo
client.on('messageCreate', async (message) => {
  if (message.author.bot) return;

  const serverPrefix = prefixes[message.guild?.id] || '=';
  if (!message.content.startsWith(serverPrefix)) return;

  const args = message.content.slice(serverPrefix.length).trim().split(/ +/);
  const commandName = args.shift().toLowerCase();

  const command = client.commands.get(commandName) || client.interacciones.get(commandName);
  if (!command) return;

  try {
    await command.execute(message, args, null);
  } catch (error) {
    console.error('❌ Error ejecutando comando:', error);
    message.reply('❌ Hubo un error al ejecutar ese comando.').catch(console.error);
  }
});

// Listener para comandos slash
client.on('interactionCreate', async (interaction) => {
  if (!interaction.isChatInputCommand()) return;

  const command = client.commands.get(interaction.commandName) || client.interacciones.get(interaction.commandName);
  if (!command) return;

  try {
    await command.execute(null, [], interaction);
  } catch (error) {
    console.error('❌ Error ejecutando interacción:', error);

    try {
      if (interaction.replied || interaction.deferred) {
        await interaction.followUp({ content: '❌ Hubo un error al ejecutar ese comando.', ephemeral: true });
      } else {
        await interaction.reply({ content: '❌ Hubo un error al ejecutar ese comando.', ephemeral: true });
      }
    } catch (err) {
      console.error('❌ No se pudo enviar respuesta de error:', err);
    }
  }
});

// -----------------------------
// Manejo global de errores
// -----------------------------
process.on('unhandledRejection', (reason, promise) => {
  console.error('❌ Promesa rechazada no manejada:', reason);
});

process.on('uncaughtException', (error) => {
  console.error('❌ Excepción no capturada:', error);
});

process.on('uncaughtExceptionMonitor', (error, origin) => {
  console.error('❌ Excepción monitor no capturada:', error, origin);
});

// -----------------------------
client.login(TOKEN).catch(err => {
  console.error('❌ No se pudo iniciar sesión en Discord:', err);
  process.exit(1);
});
