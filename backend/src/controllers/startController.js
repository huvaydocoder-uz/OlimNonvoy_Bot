/**
 * /start, til tanlash va asosiy menyu logikasi
 */
const config = require('../config/default');
const { t, DEFAULT_LANGUAGE } = require('../utils/i18n');
const { escapeHtml, formatPrice } = require('../utils/format');
const { languageKeyboard, mainKeyboard, openAppKeyboard, webAppUrl, contactKeyboard } = require('../utils/keyboards');
const { Order } = require('../models');
const logger = require('../utils/logger');
const { setAdminCommands } = require('../utils/commands');

/** Chat uchun pastki chap "Menyu" tugmasini (Menu Button) Mini App'ga bog'lash */
async function setMenuButton(ctx, lang) {
  try {
    await ctx.telegram.setChatMenuButton({
      chatId: ctx.chat.id,
      menuButton: { type: 'web_app', text: t(lang, 'menuButton'), web_app: { url: webAppUrl(lang) } },
    });
  } catch (error) {
    logger.warn('Menu button o\'rnatilmadi:', error.message);
  }
}

/** Xush kelibsiz xabari + asosiy klaviatura + Mini App tugmasi */
async function sendWelcome(ctx) {
  const lang = ctx.state.lang;
  const name = escapeHtml(ctx.from.first_name || '');

  // Menyu tugmasi va xush kelibsiz xabari parallel (tezroq javob); keyin Mini App'ni ochuvchi inline tugma
  await Promise.all([
    setMenuButton(ctx, lang),
    ctx.reply(t(lang, 'start.welcome', { name }), { parse_mode: 'HTML', ...mainKeyboard(lang) }),
  ]);
  await ctx.reply(t(lang, 'start.openMenu'), openAppKeyboard(lang));
}

/** /start — til tanlanmagan bo'lsa avval tilni so'raymiz */
async function start(ctx) {
  if (ctx.chat.type !== 'private') return;
  // Do'kon egasi botni birinchi marta ochganda — uning menyusiga /admin qo'shiladi
  if (config.admin.ids.includes(String(ctx.from.id))) {
    await setAdminCommands(ctx.telegram, ctx.from.id, ctx.state.user.language || DEFAULT_LANGUAGE);
  }
  // t.me/<bot>?start=admin — admin panel tugmasi (guruhdagi /admin havolasidan)
  if (ctx.payload === 'admin') {
    await require('./adminController').adminPanel(ctx);
    return;
  }

  if (!ctx.state.user.language) {
    // Til so'ralmaydi: o'zbekcha (keyin "🌐 Tilni o'zgartirish" / /lang)
    if (config.brand.askLanguageOnStart !== false) {
      await ctx.reply(t(DEFAULT_LANGUAGE, 'language.choose'), languageKeyboard());
      return;
    }
    await ctx.state.user.update({ language: DEFAULT_LANGUAGE });
    ctx.state.lang = DEFAULT_LANGUAGE;
  }
  await sendWelcome(ctx);
}

/** Til tugmasi bosilganda: lang:uz | lang:ru */
async function chooseLanguage(ctx) {
  const lang = ctx.match[1];
  await ctx.state.user.update({ language: lang });
  ctx.state.lang = lang;

  await ctx.answerCbQuery();
  await ctx.editMessageText(t(lang, 'language.changed')).catch(() => {});
  await sendWelcome(ctx);
}

/** "🌐 Tilni o'zgartirish" */
async function askLanguage(ctx) {
  await ctx.reply(t(ctx.state.lang, 'language.choose'), languageKeyboard());
}

/** "🍔 Menyu" matnli tugmasi — Mini App'ni ochuvchi inline tugma yuboradi */
async function openMenu(ctx) {
  await ctx.reply(ctx.t('start.openMenu'), openAppKeyboard(ctx.state.lang));
}

/** "📞 Aloqa" */
async function contactInfo(ctx) {
  const phone = escapeHtml(config.bot.supportPhone);
  // https://t.me/KATTAOLIM -> @KATTAOLIM (Telegram o'zi bosiladigan havolaga aylantiradi)
  const username = /t\.me\/([A-Za-z0-9_]{4,})/.exec(config.bot.telegramUrl || '')?.[1];
  const lines = [
    phone ? ctx.t('contact.phoneLine', { phone }) : '',
    username ? ctx.t('contact.telegramLine', { username }) : '',
  ].join('');
  await ctx.reply(ctx.t('contact.info', { phone, phoneLine: lines }), {
    parse_mode: 'HTML',
    link_preview_options: { is_disabled: true },
    ...contactKeyboard(),
  });
}

/** Foydalanuvchi "📱 Raqamni yuborish" orqali kontaktini yuborganda */
async function savePhone(ctx) {
  const { contact } = ctx.message;
  // Faqat o'z raqamini qabul qilamiz
  if (contact.user_id !== ctx.from.id) return;

  const phone = contact.phone_number.startsWith('+') ? contact.phone_number : `+${contact.phone_number}`;
  await ctx.state.user.update({ phone });
  await ctx.reply(ctx.t('phone.saved', { phone }), mainKeyboard(ctx.state.lang));
}

/** "🛒 Buyurtmalarim" — so'nggi 5 ta buyurtma */
async function myOrders(ctx) {
  const lang = ctx.state.lang;
  const orders = await Order.findAll({
    where: { userId: ctx.state.user.id },
    order: [['createdAt', 'DESC']],
    limit: 5,
  });

  if (!orders.length) {
    await ctx.reply(t(lang, 'orders.empty'), openAppKeyboard(lang));
    return;
  }

  const locale = lang === 'ru' ? 'ru-RU' : 'uz-UZ';
  const lines = orders.map((order) =>
    t(lang, 'orders.item', {
      id: order.id,
      date: new Date(order.createdAt).toLocaleString(locale, { dateStyle: 'short', timeStyle: 'short' }),
      total: formatPrice(order.total),
      status: t(lang, `status.${order.status}`),
    }),
  );

  await ctx.reply(`${t(lang, 'orders.title')}\n\n${lines.join('\n\n')}`, { parse_mode: 'HTML' });
}

/** /id — joriy chat ID si (admin guruhni sozlash uchun) */
async function chatId(ctx) {
  await ctx.reply(ctx.t('admin.chatId', { id: ctx.chat.id }), { parse_mode: 'HTML' });
}

/** Tushunarsiz xabar */
async function fallback(ctx) {
  if (ctx.chat?.type !== 'private') return;
  await ctx.reply(ctx.t('unknown'), openAppKeyboard(ctx.state.lang));
}

module.exports = {
  start,
  chooseLanguage,
  askLanguage,
  openMenu,
  contactInfo,
  savePhone,
  myOrders,
  chatId,
  fallback,
  setMenuButton,
};
