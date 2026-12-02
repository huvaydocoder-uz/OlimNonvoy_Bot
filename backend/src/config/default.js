/**
 * Markaziy sozlamalar / Центральная конфигурация.
 * Barcha qiymatlar .env faylidan o'qiladi, kod ichida maxfiy ma'lumot saqlanmaydi.
 */
const crypto = require('crypto');
const path = require('path');

require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

const toInt = (value, fallback) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const env = process.env.NODE_ENV || 'development';

// Do'kon (brend): nomi, egasi, aloqa, katalog — src/brands/<BRAND>.js
const { brand } = require('../brands');
// Do'kon egasining Telegram ID si: buyurtmalar shu chatga keladi va admin panelga parolsiz kiradi
const OWNER_TELEGRAM_ID = brand.ownerTelegramId;

/** "https://site.uz/app?x=1" -> "https://site.uz" (CORS faqat origin bilan ishlaydi) */
const toOrigin = (value) => {
  try {
    return new URL(value).origin;
  } catch {
    return value;
  }
};

const config = {
  brand,
  env,
  isProduction: env === 'production',

  bot: {
    token: process.env.BOT_TOKEN,
    // Buyurtmalar tushadigan admin yoki guruh chat ID (guruh uchun "-100..." ko'rinishida)
    // Bo'sh bo'lsa — do'kon egasining shaxsiy chati (OWNER_TELEGRAM_ID)
    adminChatId: process.env.ADMIN_CHAT_ID || OWNER_TELEGRAM_ID || null,
    // Admin xabarlari tili: uz | ru
    adminLanguage: process.env.ADMIN_LANGUAGE === 'ru' ? 'ru' : 'uz',
    // Mini App manzili (Telegram faqat HTTPS qabul qiladi)
    webAppUrl: process.env.WEBAPP_URL || 'https://example.com',
    // Do'kon aloqa ma'lumotlari (bot "Aloqa" xabari). Render'dagi eski SUPPORT_PHONE bu yerdagi to'g'ri raqamni
    // almashtirib qo'ymasligi uchun muhit o'zgaruvchisidan o'qilmaydi — o'zgartirish faqat shu yerda.
    supportPhone: brand.contacts.phone || '',
    // Aloqa: Telegram kanal/akkaunt va Instagram (bot "Aloqa" xabarida tugma sifatida)
    telegramUrl: brand.contacts.telegramUrl || '',
    instagramUrl: brand.contacts.instagramUrl || '',
    // Do'kon nomi (bot xabarlari va invoice'da)
    shopName: brand.shopName,
    // Webhook rejimi: domen ko'rsatilsa bot long polling o'rniga webhook orqali ishlaydi
    // (Render/Railway kabi "uxlab qoladigan" hostinglar uchun shart). Bo'sh — long polling (VPS).
    // Render o'z manzilini RENDER_EXTERNAL_URL da beradi — u yerda qo'lda yozish shart emas
    // Vercel'da — loyihaning doimiy production manzili (VERCEL_PROJECT_PRODUCTION_URL, protokolsiz)
    webhookDomain: (
      process.env.WEBHOOK_DOMAIN ||
      process.env.RENDER_EXTERNAL_URL ||
      (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '')
    ).replace(/\/+$/, ''),
    // Telegram so'rovlarini tekshirish uchun maxfiy kalit (berilmasa tokendan hosil qilinadi)
    webhookSecret:
      process.env.WEBHOOK_SECRET ||
      crypto.createHash('sha256').update(`webhook:${process.env.BOT_TOKEN || ''}`).digest('hex').slice(0, 48),
  },

  db: {
    url: process.env.DATABASE_URL,
    logging: process.env.DB_LOGGING === 'true',
  },

  server: {
    port: toInt(process.env.PORT, 4000),
    // Vergul bilan ajratilgan ruxsat etilgan originlar (Mini App domeni)
    corsOrigins: (process.env.CORS_ORIGINS || process.env.WEBAPP_URL || '*')
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean)
      .map((origin) => (origin === '*' ? origin : toOrigin(origin))),
  },

  auth: {
    // initData necha soniya amal qiladi (default: 24 soat)
    initDataMaxAge: toInt(process.env.INIT_DATA_MAX_AGE, 86400),
    // Faqat lokal ishlab chiqish uchun: Telegramsiz brauzerda test qilish
    allowDevAuth: env !== 'production' && process.env.ALLOW_DEV_AUTH === 'true',
  },

  admin: {
    // Admin panelga Telegram orqali parolsiz kirish: buyurtmalar guruhi (ADMIN_CHAT_ID) a'zolari va shu ID lar
    ids: [
      ...new Set(
        [OWNER_TELEGRAM_ID || '', ...(process.env.ADMIN_IDS || '').split(',')]
          .map((id) => id.trim())
          .filter((id) => /^\d+$/.test(id)),
      ),
    ],
    // Admin paroli (kamida 8 belgi): botda /admin → parol → admin bo'ladi; brauzerdan admin panelga kirish ham.
    // Bo'sh — faqat Telegram ID / guruh orqali
    password: (process.env.ADMIN_PASSWORD || '').length >= 8 ? process.env.ADMIN_PASSWORD : '',
    // Kirish necha kun amal qiladi
    sessionDays: toInt(process.env.ADMIN_SESSION_DAYS, 30),
  },

  payments: {
    // BotFather -> Payments orqali olingan Payme/Click provider token
    providerToken: process.env.PAYMENT_PROVIDER_TOKEN || '',
  },

  order: {
    // Order Bump (qo'shimcha taklif) narxi, so'mda. Bo'sh — taklif mahsulotining o'z narxi
    bumpPrice: process.env.ORDER_BUMP_PRICE ? toInt(process.env.ORDER_BUMP_PRICE, null) : null,
    minTotal: toInt(process.env.MIN_ORDER_TOTAL, 0),
    maxItemQuantity: 50,
    // Bitta foydalanuvchi 10 daqiqada nechta buyurtma bera oladi (spam/xato bosishlardan himoya)
    maxOrdersPer10Min: toInt(process.env.MAX_ORDERS_PER_10_MIN, 5),
  },
};

if (!config.bot.token) {
  throw new Error('BOT_TOKEN .env faylida ko\'rsatilmagan');
}
if (!config.db.url) {
  throw new Error('DATABASE_URL .env faylida ko\'rsatilmagan');
}

// Production: xavfli yoki yetishmayotgan sozlamalar bilan ishga tushmaymiz — buyurtmalar yo'qolmasin
if (config.isProduction) {
  const problems = [];
  const isHttps = (value) => /^https:\/\//.test(value) && !/example\.com|your-mini-app/.test(value);
  if (!isHttps(config.bot.webAppUrl)) problems.push('WEBAPP_URL — Mini App\'ning haqiqiy HTTPS manzili bo\'lishi kerak');
  if (config.server.corsOrigins.includes('*')) problems.push('CORS_ORIGINS — "*" emas, Mini App domeni bo\'lishi kerak');
  if (config.bot.webhookDomain && !isHttps(config.bot.webhookDomain)) problems.push('WEBHOOK_DOMAIN — https:// bilan boshlanishi kerak');
  if (problems.length) {
    throw new Error(`Production sozlamalari to'liq emas:\n  - ${problems.join('\n  - ')}`);
  }
}

module.exports = config;
