/**
 * Bot profili: "Katalog" menyu tugmasi (Mini App), komandalar va tavsiflar (brend faylidan).
 * Render (index.js) va Vercel (serverless.js) uchun umumiy.
 */
const config = require('../config/default');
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

  // Komandalar: standart (rus), o'zbek tilida va adminlar uchun /admin
  await setupCommands(bot.telegram);

  // Bot profilidagi tavsif (chat ochilganda ko'rinadi) — brend faylidan; standart tildagisi language_code'siz
  const { descriptions } = config.brand;
  // Har biri alohida: bitta xato (masalan, Telegram rate limit) qolgan tavsiflarni to'xtatib qo'ymasin
  for (const [lang, text] of Object.entries(descriptions)) {
    const extra = lang === DEFAULT_LANGUAGE ? {} : { language_code: lang };
    for (const [method, payload] of [
      ['setMyShortDescription', { short_description: text.short }],
      ['setMyDescription', { description: text.full }],
    ]) {
      await bot.telegram
        .callApi(method, { ...payload, ...extra })
        .catch((error) => logger.warn(`${method} (${lang}) o'rnatilmadi:`, error.message));
    }
  }
}

const ALLOWED_UPDATES = ['message', 'callback_query', 'pre_checkout_query'];
const WEBHOOK_PATH = '/telegram/webhook';

module.exports = { configureBotProfile, ALLOWED_UPDATES, WEBHOOK_PATH };
