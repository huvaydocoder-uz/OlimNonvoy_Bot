/**
 * Vercel (serverless) kirish nuqtasi: api/index.js shu modulni eksport qiladi.
 *
 * Vercel'da server doim ishlab turmaydi — so'rov kelganda uyg'onadi. Shuning uchun:
 *  - tayyorgarlik (baza, jadvallar, katalog, sozlamalar, bot) birinchi so'rovda bir marta bajariladi;
 *  - Telegram webhook'i faqat PRODUCTION deploy'da va manzil o'zgargandagina qayta o'rnatiladi
 *    (preview deploy'lar botni "o'g'irlab" ketmasligi uchun), shu paytda bot profili ham yangilanadi;
 *  - javob qaytgach funksiya to'xtatilishi mumkin — barcha Telegram xabarlari javobdan OLDIN yuboriladi.
 */
const config = require('./config/default');
const logger = require('./utils/logger');
const bot = require('./core/bot');
const { sequelize, connectDatabase } = require('./database/connection');
const { syncDatabase } = require('./database/sync');
const { seedProducts } = require('./database/seed');
const { Product, Setting } = require('./models');
const { registerBotRoutes } = require('./routes/bot.routes');
const { createServer } = require('./server');
const { loadSettings } = require('./utils/settings');
const { configureBotProfile, ALLOWED_UPDATES, WEBHOOK_PATH } = require('./core/botProfile');

registerBotRoutes(bot);

const app = createServer({
  webhook: { path: WEBHOOK_PATH, handler: bot.webhookCallback(WEBHOOK_PATH, { secretToken: config.bot.webhookSecret }) },
});

/** Telegram webhook'i shu deploy manziliga qaratilganmi — bo'lmasa qaratamiz (faqat production) */
async function ensureWebhook() {
  if (process.env.VERCEL_ENV !== 'production' || !config.bot.webhookDomain) return;
  const url = `${config.bot.webhookDomain}${WEBHOOK_PATH}`;
  const info = await bot.telegram.getWebhookInfo();
  if (info.url === url) return;
  await bot.telegram.setWebhook(url, { secret_token: config.bot.webhookSecret, allowed_updates: ALLOWED_UPDATES });
  logger.info(`🤖 Webhook o'rnatildi: ${url}`);
  await configureBotProfile().catch((error) => logger.warn('Bot profili sozlanmadi:', error.message));
}

// Har bir deploy'ning o'z ID si: jadval tekshiruvi deploy'da bir marta bajariladi
const DEPLOY_ID = process.env.VERCEL_DEPLOYMENT_ID || process.env.VERCEL_GIT_COMMIT_SHA || 'local';

/**
 * Baza: jadval/ustunlar va katalog — shu deploy'da birinchi marta (keyingi uyg'onishlarda bitta tez so'rov),
 * so'ng sozlamalar keshga. Shu bilan bot "uxlab" qolgandan keyingi birinchi javob ham tez bo'ladi.
 */
async function prepareDatabase() {
  await connectDatabase();
  const [rows] = await sequelize.query("SELECT value FROM settings WHERE key = 'schemaDeploy'").catch(() => [[]]);
  if (rows[0]?.value !== DEPLOY_ID) {
    // Faqat yetishmayotgan jadval/ustunlar yaratiladi (mavjud ma'lumotlarga tegilmaydi)
    await syncDatabase({ alter: false });
    if ((await Product.count()) === 0) await seedProducts();
    await Setting.upsert({ key: 'schemaDeploy', value: DEPLOY_ID });
  }
  await loadSettings();
}

let ready = null;
function prepare() {
  ready ??= Promise.all([
    prepareDatabase(),
    bot.botInfo ? null : bot.telegram.getMe().then((info) => {
      bot.botInfo = info;
    }),
    ensureWebhook(),
  ]).catch((error) => {
    ready = null; // keyingi so'rovda qayta urinamiz
    throw error;
  });
  return ready;
}

module.exports = async function handler(req, res) {
  try {
    await prepare();
  } catch (error) {
    logger.error('Tayyorgarlikda xatolik:', error);
    res.statusCode = 503;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'STARTING' }));
    return;
  }
  app(req, res);
};
