/**
 * Bot profili: "Katalog" menyu tugmasi (Mini App), komandalar va tavsiflar (brend faylidan).
 * Render (index.js) va Vercel (serverless.js) uchun umumiy.
 */
const config = require('../config/default');
const bot = require('./bot');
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
  for (const [lang, text] of Object.entries(descriptions)) {
    const extra = lang === DEFAULT_LANGUAGE ? {} : { language_code: lang };
    await bot.telegram.callApi('setMyShortDescription', { short_description: text.short, ...extra });
    await bot.telegram.callApi('setMyDescription', { description: text.full, ...extra });
  }
}

const ALLOWED_UPDATES = ['message', 'callback_query', 'pre_checkout_query'];
const WEBHOOK_PATH = '/telegram/webhook';

module.exports = { configureBotProfile, ALLOWED_UPDATES, WEBHOOK_PATH };
