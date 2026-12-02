/**
 * Do'kon brendi: Olim Nonvoy (src/brands/olim.js — mahsulotlar, kontaktlar, bot tavsifi).
 */
// BRAND .env dan ham o'qilishi uchun (config'dan oldin talab qilinishi mumkin)
require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });

const BRANDS = {
  olim: () => require('./olim'),
};

const id = (process.env.BRAND || 'olim').trim().toLowerCase();
if (!BRANDS[id]) {
  throw new Error(`Noma'lum BRAND="${id}". Mavjudlari: ${Object.keys(BRANDS).join(', ')}`);
}

module.exports = { brand: BRANDS[id](), BRAND_IDS: Object.keys(BRANDS) };
