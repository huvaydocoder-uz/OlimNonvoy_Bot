/**
 * Non Muqaddas — tandir noni va bulochkalar (Toshkent). NEXT_PUBLIC_BRAND=olim.
 * Ranglar — non qobig'idan iliq jigarrang (oq matn bilan kontrast ≥ 4.5:1).
 */
import type { BrandConfig } from '../brandTypes';

const img = (path: string) => `/brands/olim/${path}`;

export const olim: BrandConfig = {
  id: 'olim',
  // Hamma narsa o'zbekcha; mijoz xohlasa rus tiliga o'tadi (ilovada yoki botda)
  defaultLang: 'uz',
  name: 'Non Muqaddas',
  tagline: { ru: 'Хлеб из тандыра', uz: 'Tandir noni' },
  description: 'Non Muqaddas — свежий хлеб из тандыра с доставкой по Ташкенту',
  logo: img('logo-nm.png'),
  colors: {
    brand: '#9C4A1A',
    onBrand: '#FFFFFF',
    brandSoft: '#FBEEDF',
    brandInk: '#7A3810',
  },
  chrome: '#F6F3EE',
  botUsername: 'non_muqaddas_bot',
  contacts: { phone: '+998 90 996 51 61', telegram: 'KATTAOLIM', instagram: '' },
  promises: [
    { icon: 'flame', text: { ru: 'Свежий хлеб из тандыра каждый день', uz: 'Har kuni tandirdan yangi non' } },
    { icon: 'truck', text: { ru: 'Доставка по Ташкенту', uz: "Toshkent bo'ylab yetkazib beramiz" } },
  ],
  delivery: { ru: 'Уточним при подтверждении', uz: 'Tasdiqlashda aniqlaymiz' },
  categories: [{ id: 'bread', image: img('products/patir.jpg') }],
  addOnCategory: '',
  heroImage: img('promo/hero.jpg'),
  heroCategory: 'bread',
  onboardingImages: [img('promo/patir-tall.jpg'), img('promo/bulochka-tall.jpg'), img('promo/brand-story.jpg')],
  stories: [
    { id: 'olim-patir', image: img('promo/patir-tall.jpg'), title: 'stories.s1Title', text: 'stories.s1Text' },
    { id: 'olim-bulochka', image: img('promo/bulochka-tall.jpg'), title: 'stories.s2Title', text: 'stories.s2Text' },
    { id: 'olim-brand', image: img('promo/brand-story.jpg'), title: 'stories.s3Title', text: 'stories.s3Text' },
  ],
  // Barcha matnlar: src/locales/*.json
  locales: { uz: {}, ru: {} },
};
