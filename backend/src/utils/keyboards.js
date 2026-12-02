/**
 * Bot klaviaturalari / Клавиатуры бота
 */
const { Markup } = require('telegraf');
const config = require('../config/default');
const { t, DEFAULT_LANGUAGE } = require('./i18n');

/** Mini App manziliga til parametrini qo'shish (?lang=uz) */
const webAppUrl = (lang) => {
  const url = new URL(config.bot.webAppUrl);
  url.searchParams.set('lang', lang);
  return url.toString();
};

/** Admin panel manzili: <Mini App>/admin/ (GitHub Pages) */
const adminPanelUrl = () => {
  const url = new URL(config.bot.webAppUrl);
  url.search = '';
  url.hash = '';
  if (!url.pathname.endsWith('/')) url.pathname += '/';
  return new URL('admin/', url).toString();
};

/** "Aloqa" xabari ostidagi tugmalar: Telegram va Instagram */
const contactKeyboard = () => {
  const buttons = [
    config.bot.telegramUrl && Markup.button.url('✈️ Telegram', config.bot.telegramUrl),
    config.bot.instagramUrl && Markup.button.url('📷 Instagram', config.bot.instagramUrl),
  ].filter(Boolean);
  return buttons.length ? Markup.inlineKeyboard([buttons]) : {};
};

/** Til tanlash (inline) */
const languageKeyboard = () => {
  const ru = Markup.button.callback('🇷🇺 Русский', 'lang:ru');
  const uz = Markup.button.callback("🇺🇿 O'zbekcha", 'lang:uz');
  // Brendning standart tili birinchi
  return Markup.inlineKeyboard([DEFAULT_LANGUAGE === 'uz' ? [uz, ru] : [ru, uz]]);
};

/**
 * Asosiy pastki menyu (reply keyboard).
 * Eslatma: Mini App inline tugma / menyu tugmasi orqali ochiladi — reply keyboard'dagi
 * web_app tugmasi initData (foydalanuvchi ma'lumoti) yubormaydi.
 */
const mainKeyboard = (lang) =>
  Markup.keyboard([
    [t(lang, 'buttons.menu')],
    [t(lang, 'buttons.orders'), t(lang, 'buttons.contact')],
    [t(lang, 'buttons.language'), Markup.button.contactRequest(t(lang, 'buttons.sharePhone'))],
  ]).resize();

/** Mini App'ni ochuvchi inline tugma */
const openAppKeyboard = (lang) =>
  Markup.inlineKeyboard([[Markup.button.webApp(t(lang, 'buttons.openApp'), webAppUrl(lang))]]);

/** Admin uchun buyurtma holatini boshqarish tugmalari */
const adminOrderKeyboard = (order, lang = config.bot.adminLanguage) => {
  const btn = (key, action) => Markup.button.callback(t(lang, `admin.${key}`), `order:${action}:${order.id}`);

  switch (order.status) {
    case 'new':
      return Markup.inlineKeyboard([[btn('confirm', 'confirmed'), btn('cancel', 'cancelled')]]);
    case 'confirmed':
      return Markup.inlineKeyboard([[btn('deliver', 'delivering'), btn('cancel', 'cancelled')]]);
    case 'delivering':
      return Markup.inlineKeyboard([[btn('complete', 'completed')]]);
    default:
      return Markup.inlineKeyboard([]);
  }
};

module.exports = { languageKeyboard, mainKeyboard, openAppKeyboard, adminOrderKeyboard, webAppUrl, adminPanelUrl, contactKeyboard };
