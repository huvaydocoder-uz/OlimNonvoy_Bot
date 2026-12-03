/**
 * Sozlamalar keshi: ishga tushganda bazadan o'qiladi, admin o'zgartirganda yangilanadi.
 * Sinxron o'qish (getCards) — buyurtma va /api/config tez ishlashi uchun.
 *
 * To'lov kartalari (3 tagacha) — "cards" kalitida JSON: [{ number, holder, bank, type }].
 * Eski bitta karta (cardNumber / cardHolder / cardBank) birinchi o'qishda avtomatik ro'yxatga o'tkaziladi.
 */
const { Setting } = require('../models');
const logger = require('./logger');

const MAX_CARDS = 3;
const CARD_TYPES = ['uzcard', 'humo', 'visa'];
const LEGACY_KEYS = ['cardNumber', 'cardHolder', 'cardBank'];
const KEYS = ['cards', ...LEGACY_KEYS];

const cache = { cards: [] };
let loadedAt = 0;

const digitsOf = (value) => String(value || '').replace(/\D/g, '');

/** Karta turi raqamning boshidan: 9860 — Humo, 4 — Visa, qolgani (8600, 5614) — Uzcard */
function detectCardType(number) {
  const digits = digitsOf(number);
  if (digits.startsWith('9860')) return 'humo';
  if (digits.startsWith('4')) return 'visa';
  return 'uzcard';
}

/** Bazadagi qiymatni tekshirib, toza ro'yxatga aylantiradi (buzilgan yozuvlar tashlab yuboriladi) */
function normalizeCards(list) {
  if (!Array.isArray(list)) return [];
  return list
    .map((card) => {
      const number = digitsOf(card?.number);
      if (number.length !== 16) return null;
      return {
        number,
        holder: String(card.holder || '').trim().slice(0, 60),
        bank: String(card.bank || '').trim().slice(0, 60),
        type: CARD_TYPES.includes(card.type) ? card.type : detectCardType(number),
      };
    })
    .filter(Boolean)
    .slice(0, MAX_CARDS);
}

async function loadSettings() {
  try {
    const rows = await Setting.findAll({ where: { key: KEYS } });
    const values = Object.fromEntries(rows.map((row) => [row.key, row.value || '']));
    if (values.cards !== undefined) {
      let parsed = [];
      try {
        parsed = JSON.parse(values.cards || '[]');
      } catch {
        logger.warn("Sozlamalar: 'cards' JSON emas — bo'sh ro'yxat");
      }
      cache.cards = normalizeCards(parsed);
    } else {
      // Eski format: bitta karta
      cache.cards = normalizeCards(
        values.cardNumber ? [{ number: values.cardNumber, holder: values.cardHolder, bank: values.cardBank }] : [],
      );
    }
    loadedAt = Date.now();
  } catch (error) {
    logger.warn("Sozlamalar o'qilmadi:", error.message);
  }
  return getSettings();
}

/**
 * Vercel'da serverning bir nechta nusxasi ishlaydi: admin bir nusxada kartani saqlasa, boshqasi buni bilmaydi.
 * Shuning uchun kesh maxAgeMs dan eski bo'lsa bazadan qayta o'qiymiz (0 — har doim).
 */
async function refreshSettings(maxAgeMs = 10_000) {
  if (Date.now() - loadedAt > maxAgeMs) await loadSettings();
  return getSettings();
}

/** Kartalar ro'yxatini saqlash (allaqachon tekshirilgan bo'lishi kerak — admin.routes) */
async function saveCards(cards) {
  const clean = normalizeCards(cards);
  await Setting.upsert({ key: 'cards', value: JSON.stringify(clean) });
  // Eski bitta karta kalitlari endi ishlatilmaydi — chalkashlik bo'lmasin
  await Setting.destroy({ where: { key: LEGACY_KEYS } });
  cache.cards = clean;
  loadedAt = Date.now();
  return getSettings();
}

const getSettings = () => ({ cards: cache.cards.map((card) => ({ ...card })) });

/** "8600123412341234" -> "8600 1234 1234 1234" */
const formatCardNumber = (digits) => digitsOf(digits).replace(/(\d{4})(?=\d)/g, '$1 ');

/** Mijozga ko'rsatiladigan kartalar (raqam bo'shliqlar bilan). Bo'sh ro'yxat — "Karta orqali" usuli yashirin */
const getCards = () => cache.cards.map((card) => ({ ...card, number: formatCardNumber(card.number) }));

module.exports = {
  loadSettings,
  refreshSettings,
  saveCards,
  getSettings,
  getCards,
  formatCardNumber,
  detectCardType,
  normalizeCards,
  MAX_CARDS,
  CARD_TYPES,
};
