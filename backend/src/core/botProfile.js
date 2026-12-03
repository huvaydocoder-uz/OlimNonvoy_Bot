/**
 * Bot profili: "Katalog" menyu tugmasi (Mini App) va komandalar. Nom va tavsiflar — BotFather'da (kod tegmaydi).
 * Render (index.js) va Vercel (serverless.js) uchun umumiy.
 */
const bot = require('./bot');
const logger = require('../utils/logger');
const { t, DEFAULT_LANGUAGE } = require('../utils/i18n');
const { webAppUrl } = require('../utils/keyboards');
const { setupCommands } = require('../utils/commands');

async function configureBotProfile() {
  // Standart "Katalog" tugmasi (chat ichida pastki chap burchakda) — Mini App'ni brendning standart tilida ochadi
  await bot.telegram.setChatMenuButton({
    menuButton: { type: 'web_app', text: t(DEFAULT_LANGUAGE, 'menuButton'), web_app: { url: webAppUrl(DEFAULT_LANGUAGE) } },
  });

  // Komandalar: standart (o'zbek), rus tilida va adminlar uchun /admin
  await setupCommands(bot.telegram).catch((error) => logger.warn("Komandalar o'rnatilmadi:", error.message));

  // Bot nomi, tavsifi va qisqa tavsifi — FAQAT BotFather'da (do'kon egasi o'zi yozadi). Kod ularga tegmaydi.
}

const ALLOWED_UPDATES = ['message', 'callback_query', 'pre_checkout_query'];
const WEBHOOK_PATH = '/telegram/webhook';

module.exports = { configureBotProfile, ALLOWED_UPDATES, WEBHOOK_PATH };
