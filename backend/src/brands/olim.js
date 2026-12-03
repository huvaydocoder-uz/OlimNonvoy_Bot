/**
 * Olim Nonvoy — tandir noni va bulochkalar (Toshkent). BRAND=olim.
 * Narxlar — admin panelda o'zgartiriladi (Товары → mahsulot → Цена).
 */
const img = (name) => `/brands/olim/products/${name}.jpg`;

const products = [
  {
    slug: 'patir-non',
    category: 'bread',
    nameUz: 'Patir non',
    nameRu: 'Патир',
    descriptionUz: "Tandirda yopilgan, kunjutli, naqshinkor patir. Issiq holda yetkazamiz.",
    descriptionRu: 'Пышный узорчатый патир с кунжутом из тандыра. Привезём горячим.',
    ingredientsUz: ['Tandir noni', 'Kunjut', 'Har kuni yangi'],
    ingredientsRu: ['Из тандыра', 'Кунжут', 'Свежий каждый день'],
    price: 8000,
    unitUz: '1 dona',
    unitRu: '1 шт',
    sortOrder: 1,
    image: img('patir'),
  },
  {
    slug: 'kunjutli-bulochka',
    category: 'bread',
    nameUz: 'Kunjutli bulochka',
    nameRu: 'Булочка с кунжутом',
    descriptionUz: "Yumshoq, tilla rang qobiqli bulochka — nonushta va choy uchun.",
    descriptionRu: 'Мягкая булочка с золотистой корочкой и кунжутом — к завтраку и чаю.',
    ingredientsUz: ['Yumshoq xamir', 'Kunjut', 'Har kuni yangi'],
    ingredientsRu: ['Мягкое тесто', 'Кунжут', 'Свежая каждый день'],
    price: 4000,
    unitUz: '1 dona',
    unitRu: '1 шт',
    sortOrder: 2,
    image: img('bulochka'),
  },
];

module.exports = {
  id: 'olim',
  shopName: 'Olim Nonvoy',
  // Hamma narsa o'zbekcha; til so'ralmaydi — xohlagan mijoz "🌐 Tilni o'zgartirish" yoki /lang bilan rus tiliga o'tadi
  defaultLanguage: 'uz',
  askLanguageOnStart: false,
  // Egasi Telegram ID bilan belgilanmaydi: botda /admin → parol (ADMIN_PASSWORD, Vercel'da maxfiy) —
  // to'g'ri kiritgan har bir kishi admin bo'ladi (buyurtmalar va cheklar unga keladi)
  ownerTelegramId: null,
  // Aloqa ma'lumotlari berilganda shu yerga yoziladi (bo'sh bo'lsa — tugma va qator ko'rsatilmaydi)
  contacts: { phone: '+998 90 996 51 61', telegramUrl: 'https://t.me/KATTAOLIM', instagramUrl: '' },
  categories: ['bread'],
  descriptions: {
    ru: {
      short: 'Свежий хлеб из тандыра с доставкой по Ташкенту.',
      full: 'Olim Nonvoy — горячий патир и булочки из тандыра каждый день. Закажите в каталоге — привезём по Ташкенту.',
    },
    uz: {
      short: "Tandirdan yangi non — Toshkent bo'ylab yetkazib beramiz.",
      full: "Olim Nonvoy — har kuni tandirdan issiq patir va bulochkalar. Katalogdan buyurtma bering — Toshkent bo'ylab yetkazamiz.",
    },
  },
  // Barcha matnlar: src/locales/*.json
  locales: { uz: {}, ru: {} },
  products,
};
