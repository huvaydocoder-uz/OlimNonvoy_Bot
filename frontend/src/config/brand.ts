/**
 * Do'kon brendi: Non Muqaddas — src/config/brands/olim.ts (ranglar, rasmlar, bot nomi).
 */
import type { BrandConfig } from './brandTypes';
import { olim } from './brands/olim';

export type { PromiseIcon } from './brandTypes';

const BRANDS: Record<string, BrandConfig> = { olim };

export const brand: BrandConfig = BRANDS[process.env.NEXT_PUBLIC_BRAND || 'olim'] ?? olim;

/** Brauzer xotirasi kaliti (savatcha, sozlamalar): olim-cart, olim-settings, ... */
export const storageKey = (name: string) => `${brand.id}-${name}`;

/** <html> ga qo'yiladigan CSS o'zgaruvchilari */
export const brandCssVars = {
  '--brand': brand.colors.brand,
  '--on-brand': brand.colors.onBrand,
  '--brand-soft': brand.colors.brandSoft,
  '--brand-ink': brand.colors.brandInk,
} as Record<string, string>;
