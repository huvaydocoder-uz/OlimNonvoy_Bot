/**
 * Boshlang'ich mahsulotlar: `npm run db:seed`
 * slug bo'yicha upsert qiladi — qayta ishga tushirish xavfsiz.
 */
const { sequelize, connectDatabase } = require('./connection');
const { syncDatabase } = require('./sync');
const { Op } = require('sequelize');
const { Product } = require('../models');
const logger = require('../utils/logger');

const { brand } = require('../brands');

// Katalog — tanlangan brend fayli (src/brands/<BRAND>.js)
const { products } = brand;

async function seedProducts() {
  // Katalogda yo'q eski mahsulotlarni o'chirib qo'yamiz (buyurtmalar tarixi saqlanadi — u nusxada)
  await Product.update({ isActive: false }, { where: { slug: { [Op.notIn]: products.map((product) => product.slug) } } });
  for (const product of products) {
    await Product.upsert({ isUpsell: false, oldPrice: null, ...product, isActive: product.isActive ?? true });
  }
  logger.info(`✅ ${products.length} ta mahsulot qo'shildi/yangilandi`);
}

if (require.main === module) {
  connectDatabase()
    .then(() => syncDatabase())
    .then(() => seedProducts())
    .then(() => sequelize.close())
    .catch((error) => {
      logger.error('Seed xatoligi:', error);
      process.exit(1);
    });
}

module.exports = { seedProducts, products };
