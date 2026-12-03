/**
 * Telegram Payments: Payme/Click (UZS)
 */
const { Markup } = require('telegraf');
const config = require('../config/default');
const bot = require('../core/bot');
const { Order } = require('../models');
const { markOrderPaid, findOrderAwaitingReceipt, formatReceiptCaption } = require('./cartController');
const { t } = require('../utils/i18n');
const logger = require('../utils/logger');
const { adminRecipients } = require('../utils/admins');

const parsePayload = (payload) => {
  const match = /^order:(\d+)$/.exec(payload || '');
  return match ? Number(match[1]) : null;
};

/** To'lovdan oldin Telegram so'raydi — buyurtma hali amal qiladimi? (10 soniya ichida javob shart) */
async function preCheckout(ctx) {
  const query = ctx.preCheckoutQuery;
  const orderId = parsePayload(query.invoice_payload);
  const order = orderId ? await Order.findByPk(orderId) : null;

  const expectedAmount = order && order.total * 100;
  const ok =
    order &&
    order.paymentStatus === 'pending' &&
    order.status !== 'cancelled' &&
    query.total_amount === expectedAmount;

  if (ok) {
    await ctx.answerPreCheckoutQuery(true);
  } else {
    await ctx.answerPreCheckoutQuery(false, ctx.t ? ctx.t('errors.orderNotFound') : 'Order not found');
  }
}

/** To'lov muvaffaqiyatli o'tdi */
async function successfulPayment(ctx) {
  const payment = ctx.message.successful_payment;
  const orderId = parsePayload(payment.invoice_payload);
  if (!orderId) return;

  await markOrderPaid(orderId, payment.telegram_payment_charge_id);
  logger.info(`💳 Buyurtma #${orderId} to'landi (${payment.total_amount} ${payment.currency})`);
}

// ------------------------------------------------------------------ Kartaga o'tkazma: chek

/** Admin chek ostidagi tugmalar */
const receiptKeyboard = (orderId, lang = config.bot.adminLanguage) =>
  Markup.inlineKeyboard([
    [
      Markup.button.callback(t(lang, 'cardPayment.approve'), `pay:approve:${orderId}`),
      Markup.button.callback(t(lang, 'cardPayment.decline'), `pay:decline:${orderId}`),
    ],
  ]);

/**
 * Mijoz shaxsiy chatda rasm (yoki rasm-fayl) yubordi — kartaga o'tkazma chekimi?
 * Oxirgi to'lanmagan "karta" buyurtmasiga biriktiriladi va admin'ga tasdiqlash uchun yuboriladi.
 */
async function receiveReceipt(ctx) {
  if (ctx.chat?.type !== 'private') return;
  const message = ctx.message;
  const photo = message.photo?.[message.photo.length - 1];
  const document = message.document && /^image\/|pdf$/.test(message.document.mime_type || '') ? message.document : null;
  const fileId = photo?.file_id ?? document?.file_id;
  if (!fileId) return;

  const order = await findOrderAwaitingReceipt(ctx.state.user.id);
  if (!order) {
    await ctx.reply(ctx.t('cardPayment.noOrder'));
    return;
  }

  await forwardReceiptToAdmins(order, { fileId, isPhoto: Boolean(photo) });
  await ctx.reply(ctx.t('cardPayment.received', { id: order.id }), { parse_mode: 'HTML' });
}

/**
 * Chekni barcha adminlarga (ADMIN_CHAT_ID / egasi va parol bilan kirgan adminlar) tasdiqlash tugmalari bilan yuborish
 * va buyurtmaga biriktirish.
 *  - bot orqali: { fileId, isPhoto } — Telegram'dagi fayl
 *  - Mini App orqali: { buffer } — yuklangan rasm; birinchi adminga fayl sifatida yuboriladi,
 *    Telegram bergan file_id qolganlariga va bazaga yoziladi (rasm serverda saqlanmaydi)
 * @returns {Promise<boolean>} kamida bitta adminga yetib bordimi
 */
async function forwardReceiptToAdmins(order, { fileId = null, isPhoto = true, buffer = null }) {
  const extra = { caption: formatReceiptCaption(order), parse_mode: 'HTML', ...receiptKeyboard(order.id) };
  const recipients = await adminRecipients();
  let telegramFileId = fileId;
  let delivered = 0;

  const send = (chatId, media) => (isPhoto ? bot.telegram.sendPhoto(chatId, media, extra) : bot.telegram.sendDocument(chatId, media, extra));

  // Yuklangan rasm: file_id olinmaguncha adminlarga birma-bir urinamiz
  const rest = [...recipients];
  while (!telegramFileId && buffer && rest.length) {
    const chatId = rest.shift();
    try {
      const message = await send(chatId, { source: buffer, filename: `chek-${order.id}.jpg` });
      telegramFileId = message.photo?.[message.photo.length - 1]?.file_id ?? message.document?.file_id ?? null;
      delivered += 1;
    } catch (error) {
      logger.error(`Chek admin'ga yuborilmadi (#${order.id} → ${chatId}):`, error.message);
    }
  }

  if (telegramFileId) {
    const results = await Promise.all(
      rest.map((chatId) =>
        send(chatId, telegramFileId).then(
          () => true,
          (error) => {
            logger.error(`Chek admin'ga yuborilmadi (#${order.id} → ${chatId}):`, error.message);
            return false;
          },
        ),
      ),
    );
    delivered += results.filter(Boolean).length;
    await order.update({ receiptFileId: telegramFileId, paymentStatus: 'pending' });
  }

  logger.info(`🧾 Buyurtma #${order.id}: chek qabul qilindi (${delivered}/${recipients.length} adminga)`);
  return Boolean(telegramFileId);
}

module.exports = { preCheckout, successfulPayment, receiveReceipt, receiptKeyboard, forwardReceiptToAdmins };
