/** Brend sozlamalari tipi (src/config/brands/*.ts) */
import type { Lang, Localized } from '@/types';

export type PromiseIcon = 'truck' | 'fish' | 'scissors' | 'snowflake' | 'flame' | 'wheat' | 'clock';

/** Matnlarni qisman almashtirish (locales/*.json ustiga yoziladi) */
export type LocaleOverride = { [key: string]: string | LocaleOverride };

export interface BrandStory {
  id: string;
  image: string;
  /** locales dagi kalitlar, masalan 'stories.s1Title' */
  title: string;
  text: string;
}

export interface BrandConfig {
  id: string;
  name: string;
  /** Standart til (foydalanuvchi o'zi tanlamaguncha) — o'zbek */
  defaultLang: Lang;
  tagline: Localized;
  /** HTML <meta description> */
  description: string;
  logo: string;
  colors: { brand: string; onBrand: string; brandSoft: string; brandInk: string };
  /** Telegram sarlavha va fon rangi */
  chrome: string;
  botUsername: string;
  contacts: { phone: string; telegram: string; instagram: string };
  promises: { icon: PromiseIcon; text: Localized }[];
  /** Savatchadagi "Доставка" qatori */
  delivery: Localized;
  categories: { id: string; image: string }[];
  /** Mahsulot oynasidagi "Qo'shib oling" qatori kategoriyasi (bo'sh — ko'rsatilmaydi) */
  addOnCategory: string;
  /** Bosh sahifa banneri va "Yangi buyurtma" tugmasi ochadigan kategoriya */
  heroImage: string;
  heroCategory: string;
  /** Onboarding 3 ta slayd rasmi */
  onboardingImages: [string, string, string];
  stories: BrandStory[];
  locales: { ru: LocaleOverride; uz: LocaleOverride };
}
