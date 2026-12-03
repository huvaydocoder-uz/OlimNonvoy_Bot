/**
 * Mini App uchun REST API
 *
 *  GET   /api/health
 *  GET   /api/config      — to'lov usullari, Order Bump narxi (ochiq)
 *  GET   /api/products    — faol mahsulotlar (ochiq)
 *  GET   /api/images/:id  — admin yuklagan mahsulot rasmi (ochiq)
 *  GET   /api/me          — joriy foydalanuvchi            (initData)
 *  PATCH /api/me          — til / telefon / manzil         (initData)
 *  GET   /api/orders      — foydalanuvchi buyurtmalari     (initData)
 *  POST  /api/orders      — yangi buyurtma                 (initData)
 *  POST  /api/orders/:id/receipt — kartaga o'tkazma cheki (rasm, initData)
 */
const express = require('express');
const config = require('../config/default');
const { Product, Order, Image } = require('../models');
const { sequelize } = require('../database/connection');
const { webAppAuth } = require('../middlewares/auth.middleware');
const { SUPPORTED_LANGUAGES } = require('../utils/i18n');
const cartController = require('../controllers/cartController');
const { getCards, refreshSettings } = require('../utils/settings');
const { forwardReceiptToAdmins } = require('../controllers/paymentController');
const logger = require('../utils/logger');

const router = express.Router();

/** async handler xatolarini bitta joyda ushlash */
const handle = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (error) {
    if (error instanceof cartController.OrderError) {
      res.status(error.status).json({ error: error.code });
      return;
    }
    logger.error(`API xatoligi ${req.method} ${req.originalUrl}:`, error);
    res.status(500).json({ error: 'INTERNAL_ERROR' });
  }
};

// Hosting "health check" uchun: baza ham javob berayotganini tekshiradi
router.get('/health', async (req, res) => {
  try {
    await sequelize.query('SELECT 1');
    // Qaysi versiya ishlayapti (Render har deploy'da commit'ni beradi) — yangilanish chiqqanini tekshirish uchun
    res.json({ ok: true, version: (process.env.RENDER_GIT_COMMIT || process.env.VERCEL_GIT_COMMIT_SHA || '').slice(0, 7) || null });
  } catch {
    res.status(503).json({ ok: false });
  }
});

router.get(
  '/config',
  handle(async (req, res) => {
    await refreshSettings();
    const bumpProduct = await cartController.findBumpProduct();
    res.json({
      currency: 'UZS',
      paymentMethods: cartController.availablePaymentMethods(),
      // Kartaga o'tkazma rekvizitlari, 3 tagacha (buyurtmadan keyin mijozga ko'rsatiladi)
      cards: getCards(),
      bump: bumpProduct ? { product: bumpProduct.toPublicJSON(), price: config.order.bumpPrice ?? bumpProduct.price } : null,
    });
  }),
);

router.get(
  '/products',
  handle(async (req, res) => {
    const products = await Product.findAll({
      where: { isActive: true },
      order: [
        ['category', 'ASC'],
        ['sortOrder', 'ASC'],
        ['id', 'ASC'],
      ],
    });
    res.json({ products: products.map((product) => product.toPublicJSON()) });
  }),
);

// Admin panelda yuklangan rasmlar: id o'zgarmaydi, shuning uchun brauzer bir yil keshlaydi
router.get(
  '/images/:id',
  handle(async (req, res) => {
    if (!/^[0-9a-f-]{36}$/i.test(req.params.id)) return res.status(404).json({ error: 'NOT_FOUND' });
    const image = await Image.findByPk(req.params.id);
    if (!image) return res.status(404).json({ error: 'NOT_FOUND' });
    res.set({
      'Content-Type': image.mimeType,
      'Cache-Control': 'public, max-age=31536000, immutable',
      'Cross-Origin-Resource-Policy': 'cross-origin',
    });
    return res.send(image.data);
  }),
);

router.get(
  '/me',
  webAppAuth,
  handle(async (req, res) => {
    res.json({ user: { ...req.user.toPublicJSON(), language: req.user.language || req.lang } });
  }),
);

router.patch(
  '/me',
  webAppAuth,
  handle(async (req, res) => {
    const { language, phone, address, location } = req.body || {};
    const updates = {};
    if (language !== undefined) {
      if (!SUPPORTED_LANGUAGES.includes(language)) return res.status(400).json({ error: 'INVALID_LANGUAGE' });
      updates.language = language;
    }
    if (phone !== undefined) updates.phone = String(phone).trim().slice(0, 32) || null;
    if (address !== undefined) updates.address = String(address).trim().slice(0, 500) || null;
    if (location !== undefined) {
      const point = cartController.parseLocation(location);
      updates.latitude = point?.latitude ?? null;
      updates.longitude = point?.longitude ?? null;
    }

    await req.user.update(updates);
    return res.json({ user: req.user.toPublicJSON() });
  }),
);

router.get(
  '/orders',
  webAppAuth,
  handle(async (req, res) => {
    const orders = await Order.findAll({
      where: { userId: req.user.id },
      order: [['createdAt', 'DESC']],
      limit: 20,
    });
    res.json({ orders: orders.map((order) => order.toPublicJSON()) });
  }),
);

router.post(
  '/orders',
  webAppAuth,
  handle(async (req, res) => {
    const { order, invoiceUrl } = await cartController.createOrder(req.user, req.lang, req.body);
    res.status(201).json({ order: order.toPublicJSON(), invoiceUrl });
  }),
);

// Chek rasmi: tarkibiga qarab tekshiriladi (sarlavhaga ishonmaymiz)
const isImage = (b) =>
  (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) ||
  b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) ||
  (b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP');

/**
 * Kartaga o'tkazma cheki — Mini App'dan (botga o'tmasdan). Rasm adminlarga tasdiqlash tugmalari bilan yuboriladi.
 * Vercel so'rov tanasi chegarasi ~4.5 MB — frontend rasmni oldindan kichraytiradi.
 */
router.post(
  '/orders/:id/receipt',
  webAppAuth,
  express.raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: '4mb' }),
  handle(async (req, res) => {
    const order = await Order.findOne({ where: { id: Number(req.params.id) || 0, userId: req.user.id } });
    if (!order) return res.status(404).json({ error: 'ORDER_NOT_FOUND' });
    if (order.paymentMethod !== 'card') return res.status(400).json({ error: 'NOT_CARD_PAYMENT' });
    if (order.paymentStatus === 'paid') return res.status(409).json({ error: 'ALREADY_PAID' });
    if (['cancelled', 'completed'].includes(order.status)) return res.status(409).json({ error: 'ORDER_CLOSED' });

    const body = req.body;
    if (!Buffer.isBuffer(body) || body.length < 100 || !isImage(body)) return res.status(400).json({ error: 'INVALID_IMAGE' });

    const full = await cartController.loadOrder(order.id);
    const delivered = await forwardReceiptToAdmins(full, { buffer: body });
    if (!delivered) return res.status(503).json({ error: 'RECEIPT_NOT_DELIVERED' });
    return res.json({ order: full.toPublicJSON() });
  }),
);

module.exports = router;
