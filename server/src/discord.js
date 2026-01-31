import { Client, GatewayIntentBits } from 'discord.js';

let client = null;
let isReady = false;

export async function initDiscordBot() {
  const token = process.env.DISCORD_BOT_TOKEN;
  
  if (!token) {
    console.log('Discord Bot: Kein Token konfiguriert, Bot deaktiviert');
    return;
  }

  client = new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildMembers,
    ],
  });

  const onReady = () => {
    if (isReady) return;
    isReady = true;
    console.log(`Discord Bot eingeloggt als: ${client.user.tag}`);
  };
  client.once('clientReady', onReady);
  client.once('ready', onReady);

  client.on('error', (error) => {
    console.error('Discord Bot Fehler:', error);
  });

  try {
    await client.login(token);
  } catch (error) {
    console.error('Discord Bot Login fehlgeschlagen:', error.message);
  }
}

export async function sendWelcomeDM(discordId, userData) {
  if (!client || !isReady) {
    console.log('Discord Bot nicht bereit, DM wird nicht gesendet');
    return { success: false, error: 'Bot nicht bereit' };
  }

  const { username, password, displayName } = userData;
  const dienstblattUrl = process.env.DIENSTBLATT_URL || 'http://localhost:5173';

  const message = `
**🚔 Willkommen beim LSPD!**

Hallo **${displayName}**,

du wurdest zum LSPD Dienstblatt hinzugefügt. Hier sind deine Zugangsdaten:

📋 **Dienstblatt:** ${dienstblattUrl}

👤 **Benutzername:** \`${displayName}\`
🔑 **Passwort:** \`${password}\`

**Erste Anmeldung:**
1. Öffne den Link zum Dienstblatt
2. Gib deinen **Vor- und Nachnamen** ein: \`${displayName}\`
3. Gib das Passwort \`${password}\` ein
4. Du wirst aufgefordert, dein Passwort zu ändern
5. Wähle ein sicheres, neues Passwort

Bei Fragen wende dich an deine Vorgesetzten.

*Diese Nachricht wurde automatisch versendet.*
  `.trim();

  try {
    const user = await client.users.fetch(discordId);
    await user.send(message);
    console.log(`Discord DM an ${discordId} gesendet`);
    return { success: true };
  } catch (error) {
    console.error(`Discord DM an ${discordId} fehlgeschlagen:`, error.message);
    return { success: false, error: error.message };
  }
}

export async function sendDismissalDM(discordId, userData) {
  if (!client || !isReady) {
    console.log('Discord Bot nicht bereit, DM wird nicht gesendet');
    return { success: false, error: 'Bot nicht bereit' };
  }

  const { displayName } = userData;

  const message = `
**🚔 LSPD Mitteilung**

Hallo **${displayName}**,

du wurdest aus dem LSPD entlassen und hast keinen Zugang mehr zum Dienstblatt.

Bei Fragen wende dich an die Fraktionsleitung.

*Diese Nachricht wurde automatisch versendet.*
  `.trim();

  try {
    const user = await client.users.fetch(discordId);
    await user.send(message);
    console.log(`Discord Entlassungs-DM an ${discordId} gesendet`);
    return { success: true };
  } catch (error) {
    console.error(`Discord DM an ${discordId} fehlgeschlagen:`, error.message);
    return { success: false, error: error.message };
  }
}

export function getDiscordBotStatus() {
  return {
    enabled: !!process.env.DISCORD_BOT_TOKEN,
    ready: isReady,
    username: client?.user?.tag || null,
  };
}
