/**
 * Admin guruhidagi buyurtma tugmalari: order:<status>:<id>
 */
const crypto = require('crypto');
const config = require('../config/default');
const logger = require('../utils/logger');
const { setAdminCommands } = require('../utils/commands');
const { t, allTranslations } = require('../utils/i18n');
const { Markup } = require('telegraf');
const { adminOrderKeyboard, adminPanelUrl } = require('../utils/keyboards');
const { isAdmin } = require('../utils/admins');
const { updateOrderStatus, formatOrderForAdmin, loadOrder, reviewCardPayment, formatReceiptCaption, OrderError } = require('./cartController');

// Ruxsat etilgan holat o'tishlari
const TRANSITIONS = {
  new: ['confirmed', 'cancelled'],
  confirmed: ['delivering', 'cancelled'],
  delivering: ['completed'],
  completed: [],
  cancelled: [],
};

const isAdminChat = (ctx) => config.bot.adminChatId && String(ctx.chat?.id) === String(config.bot.adminChatId);

async function changeOrderStatus(ctx) {
  const lang = config.bot.adminLanguage;
  if (!isAdminChat(ctx) && !(await isAdmin(ctx.from?.id))) {
    await ctx.answerCbQuery(t(lang, 'admin.notAllowed'), { show_alert: true });
    return;
  }

  const [, status, rawId] = ctx.match;
  const current = await loadOrder(Number(rawId));
  if (!current) {
    await ctx.answerCbQuery(t(lang, 'errors.orderNotFound'), { show_alert: true });
    return;
  }
  if (!TRANSITIONS[current.status].includes(status)) {
    await ctx.answerCbQuery();
    return;
  }

  const order = await updateOrderStatus(current.id, status);
  await ctx.answerCbQuery(t(lang, 'admin.updated'));
  await ctx.editMessageText(formatOrderForAdmin(order, order.user, order.bumpProduct), {
    parse_mode: 'HTML',
    ...adminOrderKeyboard(order),
  });
}

/** Chek ostidagi tugma: pay:(approve|decline):<id> — to'lovni tasdiqlash yoki rad etish */
async function reviewPayment(ctx) {
  const lang = config.bot.adminLanguage;
  if (!isAdminChat(ctx) && !(await isAdmin(ctx.from?.id))) {
    await ctx.answerCbQuery(t(lang, 'admin.notAllowed'), { show_alert: true });
    return;
  }
  const [, action, rawId] = ctx.match;
  try {
    const { order, changed } = await reviewCardPayment(Number(rawId), action === 'approve');
    await ctx.answerCbQuery(changed ? t(lang, 'admin.updated') : t(lang, 'cardPayment.alreadyPaid'));
    const result = order.paymentStatus === 'paid' ? t(lang, 'cardPayment.approvedMark') : t(lang, 'cardPayment.declinedMark');
    // Chek izohiga natija yoziladi, tugmalar olib tashlanadi (qayta bosilmasin)
    await ctx
      .editMessageCaption(`${formatReceiptCaption(order)}\n\n${result}`, { parse_mode: 'HTML', reply_markup: undefined })
      .catch(() => ctx.editMessageReplyMarkup(undefined).catch(() => {}));
  } catch (error) {
    if (error instanceof OrderError) {
      await ctx.answerCbQuery(t(lang, 'errors.orderNotFound'), { show_alert: true });
      return;
    }
    throw error;
  }
}

/**
 * /admin — admin panel (parolsiz):
 *  - shaxsiy chatda admin uchun: panelni Telegram ichida ochuvchi tugma (Telegram foydalanuvchini o'zi tasdiqlaydi)
 *  - buyurtmalar guruhida: botning shaxsiy chatiga havola (web_app tugmalari faqat shaxsiy chatda ishlaydi)
 */
async function adminPanel(ctx) {
  const lang = config.bot.adminLanguage;

  if (ctx.chat?.type === 'private') {
    if (!(await isAdmin(ctx.from?.id))) {
      // Parol o'rnatilgan bo'lsa — so'raymiz (javob shu xabarga "reply" bo'ladi: serverless'da holat saqlash shart emas)
      if (config.admin.password) {
        await ctx.reply(ctx.t('admin.passwordPrompt'), { reply_markup: { force_reply: true, input_field_placeholder: '••••••••' } });
        return;
      }
      await ctx.reply(t(lang, 'admin.panelDenied', { id: ctx.from?.id ?? '' }));
      return;
    }
    await ctx.reply(t(lang, 'admin.panelText'), Markup.inlineKeyboard([[Markup.button.webApp(t(lang, 'admin.panelButton'), adminPanelUrl())]]));
    return;
  }

  if (!isAdminChat(ctx)) return;
  const username = ctx.botInfo?.username;
  if (!username) return;
  await ctx.reply(
    t(lang, 'admin.panelGroup'),
    Markup.inlineKeyboard([[Markup.button.url(t(lang, 'admin.panelButton'), `https://t.me/${username}?start=admin`)]]),
  );
}

// ------------------------------------------------------------------ Parol bilan kirish

// Taxmin qilishdan himoya: bitta foydalanuvchi 15 daqiqada 5 ta noto'g'ri urinish
const failures = new Map();
const tooManyFailures = (userId) => {
  const entry = failures.get(userId);
  return Boolean(entry && entry.until > Date.now() && entry.count >= 5);
};
const recordFailure = (userId) => {
  const entry = failures.get(userId);
  if (!entry || entry.until < Date.now()) failures.set(userId, { count: 1, until: Date.now() + 15 * 60 * 1000 });
  else entry.count += 1;
};

const safeEqual = (a, b) => {
  const left = crypto.createHash('sha256').update(String(a)).digest();
  const right = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(left, right);
};

/**
 * Parol so'rovi xabariga javob (reply) — parolni tekshiradi. Boshqa matnlar keyingi handlerlarga o'tadi.
 * Parolli xabar chatdan o'chiriladi.
 */
async function passwordReply(ctx, next) {
  const reply = ctx.message?.reply_to_message;
  const isPrompt =
    ctx.chat?.type === 'private' &&
    config.admin.password &&
    reply?.from?.id === ctx.botInfo?.id &&
    allTranslations('admin.passwordPrompt').includes(reply?.text);
  if (!isPrompt) return next();

  await ctx.deleteMessage().catch(() => {});
  const userId = ctx.from.id;
  if (tooManyFailures(userId)) {
    await ctx.reply(ctx.t('admin.passwordLocked'));
    return undefined;
  }
  if (!safeEqual(ctx.message.text.trim(), config.admin.password)) {
    recordFailure(userId);
    await ctx.reply(ctx.t('admin.passwordWrong'));
    return undefined;
  }

  failures.delete(userId);
  await ctx.state.user.update({ isAdmin: true });
  logger.info(`🔑 Yangi admin: Telegram ID ${userId}`);
  await setAdminCommands(ctx.telegram, userId, ctx.state.lang);
  await ctx.reply(ctx.t('admin.passwordOk'), Markup.inlineKeyboard([[Markup.button.webApp(ctx.t('admin.panelButton'), adminPanelUrl())]]));
  return undefined;
}

/** /logout — parol bilan kirgan admin chiqadi (buyurtmalar endi unga kelmaydi) */
async function logout(ctx) {
  if (ctx.chat?.type !== 'private') return;
  if (!ctx.state.user.isAdmin) {
    await ctx.reply(ctx.t('admin.notAdmin'));
    return;
  }
  await ctx.state.user.update({ isAdmin: false });
  await ctx.telegram.deleteMyCommands({ scope: { type: 'chat', chat_id: ctx.from.id } }).catch(() => {});
  await ctx.reply(ctx.t('admin.loggedOut'));
}

module.exports = { changeOrderStatus, adminPanel, reviewPayment, passwordReply, logout, TRANSITIONS };
