/**
 * Savatcha va buyurtma logikasi / Логика корзины и заказов
 *
 * Narxlar HECH QACHON frontenddan olinmaydi — har doim bazadagi narx bo'yicha qayta hisoblanadi.
 */
const config = require('../config/default');
const bot = require('../core/bot');
const { sequelize } = require('../database/connection');
const { Product, Order, User } = require('../models');
const { t, DEFAULT_LANGUAGE } = require('../utils/i18n');
const { formatPrice, escapeHtml } = require('../utils/format');
const { adminOrderKeyboard, openAppKeyboard } = require('../utils/keyboards');
const logger = require('../utils/logger');
const { getCards, refreshSettings } = require('../utils/settings');
const { adminRecipients } = require('../utils/admins');

/** API javobida qaytariladigan biznes xatolik */
class OrderError extends Error {
  constructor(code, status = 400) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

// ------------------------------------------------------------------ Himoya

/** Telefon: kamida 9 ta raqam, "+998 90 123 45 67" ko'rinishida saqlanadi */
function normalizePhone(value) {
  const digits = String(value || '').replace(/\D/g, '');
  if (digits.length < 9 || digits.length > 15) return null;
  if (digits.length === 9) return `+998${digits}`; // mahalliy format: 90 123 45 67
  return `+${digits}`;
}

/** Xaritadan / geolokatsiyadan kelgan nuqta: { latitude, longitude } yoki null */
function parseLocation(location) {
  if (!location || typeof location !== 'object') return null;
  const latitude = Number(location.latitude);
  const longitude = Number(location.longitude);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  return { latitude: Math.round(latitude * 1e6) / 1e6, longitude: Math.round(longitude * 1e6) / 1e6 };
}

/** Yandex Xaritalarda nuqtani ochuvchi havola */
const mapUrl = (latitude, longitude) => `https://yandex.uz/maps/?pt=${longitude},${latitude}&z=17&l=map`;

/** Bitta foydalanuvchi qisqa vaqtda juda ko'p buyurtma bermasligi uchun (xotirada, bitta server nusxasi uchun) */
const RATE_WINDOW_MS = 10 * 60 * 1000;
const recentOrders = new Map();
function checkRateLimit(userId) {
  const now = Date.now();
  const times = (recentOrders.get(userId) || []).filter((time) => now - time < RATE_WINDOW_MS);
  if (times.length >= config.order.maxOrdersPer10Min) throw new OrderError('TOO_MANY_ORDERS', 429);
  times.push(now);
  recentOrders.set(userId, times);
}

/** Hozir faol bo'lgan to'lov usullari */
function availablePaymentMethods() {
  const methods = ['cash'];
  // Kartaga o'tkazma — admin panelda kamida bitta karta saqlangan bo'lsa
  if (getCards().length) methods.push('card');
  if (config.payments.providerToken) methods.push('payme_click');
  return methods;
}

/** Order Bump uchun mahsulot (masalan, Coca-Cola) */
const findBumpProduct = () =>
  Product.findOne({ where: { isUpsell: true, isActive: true }, order: [['sortOrder', 'ASC']] });

/**
 * Savatchani tekshirish va summani hisoblash.
 * @param {{ productId: number, quantity: number }[]} items
 * @param {boolean} withBump
 */
async function calculateCart(items, withBump) {
  if (!Array.isArray(items) || items.length === 0) throw new OrderError('CART_EMPTY');
  if (items.length > 30) throw new OrderError('CART_TOO_LARGE');

  // Bir xil mahsulotlarni birlashtiramiz
  const quantities = new Map();
  for (const item of items) {
    const productId = Number(item?.productId);
    const quantity = Number(item?.quantity);
    if (!Number.isInteger(productId) || !Number.isInteger(quantity) || quantity < 1) {
      throw new OrderError('INVALID_ITEM');
    }
    const next = (quantities.get(productId) || 0) + quantity;
    if (next > config.order.maxItemQuantity) throw new OrderError('INVALID_ITEM');
    quantities.set(productId, next);
  }

  const products = await Product.findAll({ where: { id: [...quantities.keys()], isActive: true } });
  if (products.length !== quantities.size) throw new OrderError('PRODUCT_UNAVAILABLE');

  const lines = products.map((product) => ({
    productId: product.id,
    nameUz: product.nameUz,
    nameRu: product.nameRu,
    unitUz: product.unitUz,
    unitRu: product.unitRu,
    price: product.price,
    quantity: quantities.get(product.id),
  }));
  const subtotal = lines.reduce((sum, line) => sum + line.price * line.quantity, 0);

  let bumpProduct = null;
  if (withBump) {
    bumpProduct = await findBumpProduct();
    if (!bumpProduct) throw new OrderError('BUMP_UNAVAILABLE');
  }
  // Taklif narxi: ORDER_BUMP_PRICE berilgan bo'lsa shu, aks holda mahsulotning o'z narxi (soxta chegirma yo'q)
  const bumpPrice = bumpProduct ? (config.order.bumpPrice ?? bumpProduct.price) : 0;

  return { lines, subtotal, bumpProduct, bumpPrice, total: subtotal + bumpPrice };
}

// ------------------------------------------------------------------ Xabarlar

const productName = (line, lang) => (lang === 'ru' ? line.nameRu : line.nameUz);
const productUnit = (line, lang) => (lang === 'ru' ? line.unitRu : line.unitUz);
/** "Лосось юкола (1 кг)" */
const nameWithUnit = (line, lang) => {
  const unit = productUnit(line, lang);
  return unit ? `${productName(line, lang)} (${unit})` : productName(line, lang);
};

/** To'lov holati: kartada — "chek kutilmoqda" / "chek tekshirilmoqda" ham ko'rsatiladi */
function paymentStatusLabel(order, lang) {
  if (order.paymentMethod === 'card' && order.paymentStatus === 'pending') {
    return t(lang, order.receiptFileId ? 'paymentStatus.review' : 'paymentStatus.awaitingReceipt');
  }
  return t(lang, `paymentStatus.${order.paymentStatus}`);
}

/** Admin (yoki guruh) uchun buyurtma matni */
function formatOrderForAdmin(order, user, bumpProduct, lang = config.bot.adminLanguage) {
  const currency = t(lang, 'currency');
  const customer = [user.firstName, user.lastName].filter(Boolean).join(' ') || '—';
  const username = user.username ? ` (@${escapeHtml(user.username)})` : '';

  const items = order.items.map(
    (line) =>
      `• ${escapeHtml(nameWithUnit(line, lang))} × ${line.quantity} = ${formatPrice(line.price * line.quantity)} ${currency}`,
  );
  if (order.bumpPrice > 0 && bumpProduct) {
    items.push(
      `➕ ${escapeHtml(nameWithUnit(bumpProduct, lang))} — ${t(lang, 'admin.bump')} = ${formatPrice(order.bumpPrice)} ${currency}`,
    );
  }

  return [
    t(lang, 'admin.newOrder', { id: order.id }),
    '',
    `${t(lang, 'admin.customer')}: <a href="tg://user?id=${user.telegramId}">${escapeHtml(customer)}</a>${username}`,
    `${t(lang, 'admin.phone')}: ${escapeHtml(order.phone || user.phone || '—')}`,
    `${t(lang, 'admin.address')}: ${escapeHtml(order.address)}`,
    order.latitude != null && order.longitude != null
      ? `${t(lang, 'admin.map')}: <a href="${mapUrl(order.latitude, order.longitude)}">${t(lang, 'admin.openMap')}</a>`
      : null,
    order.comment ? `${t(lang, 'admin.comment')}: ${escapeHtml(order.comment)}` : null,
    '',
    `<b>${t(lang, 'admin.items')}:</b>`,
    ...items,
    '',
    `${t(lang, 'admin.total')}: <b>${formatPrice(order.total)} ${currency}</b>`,
    `${t(lang, 'admin.payment')}: ${t(lang, `payment.${order.paymentMethod}`)} (${paymentStatusLabel(order, lang)})`,
    `${t(lang, 'admin.status')}: ${t(lang, `status.${order.status}`)}`,
  ]
    .filter((line) => line !== null)
    .join('\n');
}

/** Buyurtma va unga bog'liq ma'lumotlarni yuklash */
const loadOrder = (orderId) =>
  Order.findByPk(orderId, {
    include: [
      { model: User, as: 'user' },
      { model: Product, as: 'bumpProduct' },
    ],
  });

/** Bitta admin chatiga yangi buyurtma (tarmoq uzilsa 3 martagacha qayta urinadi) */
async function notifyAdminChat(chatId, order, attempt = 1) {
  try {
    const message = await bot.telegram.sendMessage(chatId, formatOrderForAdmin(order, order.user, order.bumpProduct), {
      parse_mode: 'HTML',
      link_preview_options: { is_disabled: true },
      ...adminOrderKeyboard(order),
    });
    // Aniq nuqta — Telegram lokatsiyasi sifatida (kuryer / Yandex buyurtmasi uchun qulay)
    if (order.latitude != null && order.longitude != null) {
      await bot.telegram
        .sendLocation(chatId, order.latitude, order.longitude, {
          reply_parameters: { message_id: message.message_id },
        })
        .catch((error) => logger.warn(`Lokatsiya yuborilmadi (#${order.id}):`, error.message));
    }
  } catch (error) {
    // Kutib turamiz (setTimeout'ni "fonda" qoldirmaymiz): Vercel javobdan keyin funksiyani to'xtatishi mumkin
    if (attempt < 3 && !/chat not found|blocked|deactivated/i.test(error.message)) {
      await new Promise((resolve) => setTimeout(resolve, attempt * 1500));
      await notifyAdminChat(chatId, order, attempt + 1);
      return;
    }
    logger.error(`❗ Admin'ga xabar yuborilmadi (#${order.id} → ${chatId}):`, error.message);
  }
}

/** Yangi buyurtma — barcha adminlarga (ADMIN_CHAT_ID / egasi va parol bilan kirgan adminlar) */
async function notifyAdmin(order) {
  const recipients = await adminRecipients();
  if (!recipients.length) {
    logger.warn(`Admin yo'q — buyurtma #${order.id} haqida xabar yuborilmadi (botda /admin orqali kiring)`);
    return;
  }
  await Promise.all(recipients.map((chatId) => notifyAdminChat(chatId, order)));
}

/** Mijozga uning tilida xabar */
async function notifyUser(user, key, params, extra = {}) {
  const lang = user.language || DEFAULT_LANGUAGE;
  try {
    await bot.telegram.sendMessage(String(user.telegramId), t(lang, key, params), { parse_mode: 'HTML', ...extra });
  } catch (error) {
    logger.warn(`Foydalanuvchiga xabar yuborilmadi (${user.telegramId}):`, error.message);
  }
}

// ------------------------------------------------------------------ To'lov (invoice)

/** Payme/Click (UZS) uchun to'lov havolasi — BotFather'da ulangan provider orqali */
async function createInvoiceLink(order, lang) {
  const count = order.items.reduce((sum, line) => sum + line.quantity, 0) + (order.bumpPrice > 0 ? 1 : 0);
  const base = {
    title: t(lang, 'invoice.title', { id: order.id }),
    description: t(lang, 'invoice.description', { count }),
    payload: `order:${order.id}`,
  };

  // Summa tiyinda (×100)
  return bot.telegram.createInvoiceLink({
    ...base,
    provider_token: config.payments.providerToken,
    currency: 'UZS',
    prices: [{ label: t(lang, 'invoice.label'), amount: order.total * 100 }],
  });
}

// ------------------------------------------------------------------ Asosiy amallar

/**
 * Mini App'dan kelgan buyurtmani yaratish.
 * @returns {{ order: Order, invoiceUrl: string | null }}
 */
async function createOrder(user, lang, payload) {
  const { items, bump = false, paymentMethod, address, phone, comment, location } = payload || {};

  // Production'da buyurtmalar qabul qiluvchi (admin guruh) sozlanmagan bo'lsa, buyurtma yo'qolib ketmasligi uchun qabul qilmaymiz
  if (config.isProduction && !(await adminRecipients()).length) throw new OrderError('ORDER_DESK_OFFLINE', 503);
  // Karta boshqa server nusxasida endigina saqlangan bo'lishi mumkin — tekshirishdan oldin yangilaymiz
  await refreshSettings(paymentMethod === 'card' ? 0 : undefined);
  if (!availablePaymentMethods().includes(paymentMethod)) throw new OrderError('PAYMENT_UNAVAILABLE');

  // Manzil: xaritadan / geolokatsiyadan tanlangan nuqta yoki matn (kamida bittasi shart)
  const point = parseLocation(location);
  let cleanAddress = String(address || '').trim().slice(0, 500);
  if (!point && cleanAddress.length < 5) throw new OrderError('INVALID_ADDRESS');
  if (!cleanAddress) cleanAddress = `📍 ${point.latitude}, ${point.longitude}`;
  // Kuryer bog'lanishi uchun telefon majburiy (naqd to'lovda ayniqsa)
  const cleanPhone = normalizePhone(phone || user.phone);
  if (!cleanPhone) throw new OrderError('INVALID_PHONE');
  const cleanComment = comment ? String(comment).trim().slice(0, 500) : null;

  const cart = await calculateCart(items, Boolean(bump));
  if (cart.total < config.order.minTotal) throw new OrderError('MIN_TOTAL');
  checkRateLimit(user.id);

  // Telegram invoice faqat Payme/Click uchun; naqd va kartaga o'tkazma — invoicesiz
  const isOnline = paymentMethod === 'payme_click';

  const order = await sequelize.transaction(async (transaction) => {
    const created = await Order.create(
      {
        userId: user.id,
        items: cart.lines,
        subtotal: cart.subtotal,
        bumpProductId: cart.bumpProduct?.id ?? null,
        bumpPrice: cart.bumpPrice,
        total: cart.total,
        paymentMethod,
        paymentStatus: 'pending',
        status: 'new',
        address: cleanAddress,
        latitude: point?.latitude ?? null,
        longitude: point?.longitude ?? null,
        phone: cleanPhone,
        comment: cleanComment,
      },
      { transaction },
    );
    // Keyingi buyurtmalar uchun manzil va telefonni eslab qolamiz
    await user.update(
      { address: cleanAddress, phone: cleanPhone, ...(point ? { latitude: point.latitude, longitude: point.longitude } : {}) },
      { transaction },
    );
    return created;
  });

  const fullOrder = await loadOrder(order.id);

  if (!isOnline) {
    // Naqd / kartaga o'tkazma: admin va mijozga xabarlar javobdan OLDIN yuboriladi (parallel, ~0.5 s) —
    // Vercel'da javobdan keyin funksiya to'xtatilishi mumkin, buyurtma xabari yo'qolmasin.
    // Funksiyalar xatolarni o'zi ushlaydi.
    await Promise.all([
      notifyAdmin(fullOrder),
      (async () => {
        await notifyUser(user, 'order.created', {
          id: order.id,
          total: formatPrice(order.total),
          payment: t(lang, `payment.${paymentMethod}`),
          address: escapeHtml(cleanAddress),
        });
        // Kartaga o'tkazma: karta rekvizitlari va "chek skrinshotini shu yerga yuboring"
        if (paymentMethod === 'card') await sendCardInstructions(fullOrder);
      })(),
    ]);
    return { order: fullOrder, invoiceUrl: null };
  }

  // Onlayn to'lov: admin'ga xabar to'lov tasdiqlangandan keyin yuboriladi (paymentController)
  try {
    const invoiceUrl = await createInvoiceLink(fullOrder, lang);
    return { order: fullOrder, invoiceUrl };
  } catch (error) {
    logger.error(`Invoice yaratilmadi (#${order.id}):`, error.message);
    await fullOrder.update({ paymentStatus: 'failed', status: 'cancelled' });
    throw new OrderError('PAYMENT_FAILED', 502);
  }
}

/** To'lov muvaffaqiyatli bo'lganda (successful_payment) */
async function markOrderPaid(orderId, chargeId) {
  const order = await loadOrder(orderId);
  if (!order || order.paymentStatus === 'paid') return order;

  await order.update({ paymentStatus: 'paid', paymentChargeId: chargeId });
  await notifyAdmin(order);
  await notifyUser(order.user, 'order.paid', { id: order.id }, openAppKeyboard(order.user.language || DEFAULT_LANGUAGE));
  return order;
}

/** Admin holatni o'zgartirganda: mijozga xabar yuboriladi */
async function updateOrderStatus(orderId, status) {
  const order = await loadOrder(orderId);
  if (!order) throw new OrderError('ORDER_NOT_FOUND', 404);
  if (order.status === status) return order;

  await order.update({ status });
  const lang = order.user.language || DEFAULT_LANGUAGE;
  await notifyUser(order.user, 'order.statusChanged', { id: order.id, status: t(lang, `status.${status}`) });
  return order;
}

// ------------------------------------------------------------------ Kartaga o'tkazma (chek bilan)

const CARD_TYPE_LABELS = { uzcard: 'Uzcard', humo: 'Humo', visa: 'Visa' };

/** Botdagi kartalar bloki: har biri — turi, raqami (bosib nusxa olinadi), egasi va banki */
function formatCardsBlock(cards) {
  return cards
    .map((card) => {
      const owner = [card.holder && `👤 ${escapeHtml(card.holder)}`, card.bank && `🏦 ${escapeHtml(card.bank)}`]
        .filter(Boolean)
        .join(' · ');
      return [`💳 <b>${CARD_TYPE_LABELS[card.type] || 'Karta'}</b>`, `<code>${card.number}</code>`, owner || null]
        .filter(Boolean)
        .join('\n');
    })
    .join('\n\n');
}

/** Mijozga: kartalar, summa va "chek skrinshotini yuboring" */
async function sendCardInstructions(order) {
  await refreshSettings();
  const cards = getCards();
  if (!cards.length) return;
  await notifyUser(order.user, cards.length > 1 ? 'cardPayment.instructionsMany' : 'cardPayment.instructions', {
    id: order.id,
    total: formatPrice(order.total),
    cards: formatCardsBlock(cards),
  });
}

/** Chek kutilayotgan oxirgi buyurtma (kartaga o'tkazma, to'lanmagan, bekor qilinmagan) */
const findOrderAwaitingReceipt = (userId) =>
  Order.findOne({
    where: { userId, paymentMethod: 'card', paymentStatus: ['pending', 'failed'], status: ['new', 'confirmed', 'delivering'] },
    order: [['createdAt', 'DESC']],
    include: [{ model: User, as: 'user' }],
  });

/** Admin uchun chek izohi */
function formatReceiptCaption(order, lang = config.bot.adminLanguage) {
  const user = order.user;
  const customer = [user.firstName, user.lastName].filter(Boolean).join(' ') || '—';
  return [
    t(lang, 'cardPayment.adminTitle', { id: order.id }),
    `${t(lang, 'admin.customer')}: <a href="tg://user?id=${user.telegramId}">${escapeHtml(customer)}</a>${user.username ? ` (@${escapeHtml(user.username)})` : ''}`,
    `${t(lang, 'admin.phone')}: ${escapeHtml(order.phone || user.phone || '—')}`,
    `${t(lang, 'admin.total')}: <b>${formatPrice(order.total)} ${t(lang, 'currency')}</b>`,
  ].join('\n');
}

/**
 * Admin chekni tasdiqladi yoki rad etdi (bot tugmasi yoki admin panel).
 * Tasdiq: to'landi + yangi buyurtma "Готовится" holatiga o'tadi. Rad: mijoz chekni qayta yuborishi mumkin.
 */
async function reviewCardPayment(orderId, approve) {
  const order = await loadOrder(orderId);
  if (!order) throw new OrderError('ORDER_NOT_FOUND', 404);
  if (order.paymentMethod !== 'card') throw new OrderError('NOT_CARD_PAYMENT');
  if (order.paymentStatus === 'paid') return { order, changed: false };

  if (approve) {
    await order.update({ paymentStatus: 'paid', ...(order.status === 'new' ? { status: 'confirmed' } : {}) });
    await notifyUser(order.user, 'cardPayment.approved', { id: order.id });
  } else {
    await order.update({ paymentStatus: 'failed' });
    const phone = escapeHtml(config.bot.supportPhone);
    await notifyUser(order.user, phone ? 'cardPayment.declined' : 'cardPayment.declinedNoPhone', { id: order.id, phone });
  }
  logger.info(`💳 Buyurtma #${order.id}: chek ${approve ? 'tasdiqlandi' : 'rad etildi'}`);
  return { order, changed: true };
}

module.exports = {
  OrderError,
  parseLocation,
  availablePaymentMethods,
  findBumpProduct,
  calculateCart,
  createOrder,
  markOrderPaid,
  updateOrderStatus,
  formatOrderForAdmin,
  loadOrder,
  paymentStatusLabel,
  sendCardInstructions,
  findOrderAwaitingReceipt,
  formatReceiptCaption,
  reviewCardPayment,
};
