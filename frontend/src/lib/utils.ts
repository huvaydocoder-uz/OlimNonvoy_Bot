import { clsx, type ClassValue } from 'clsx';
import type { Lang, Localized } from '@/types';

/**
 * Sayt ichidagi fayl yo'liga basePath qo'shish (GitHub Pages: /Fast-Delivery-Bot/...).
 * next/link avtomatik qo'shadi, lekin oddiy <img src> qo'shmaydi.
 */
const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || '';
/** Admin panelda yuklangan rasmlar backend'da: /api/images/<id> -> https://<backend>/api/images/<id> */
const API_ORIGIN = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api').replace(/\/api\/?$/, '');
export const asset = (path: string | null | undefined) => {
  if (!path) return '';
  if (path.startsWith('/api/')) return `${API_ORIGIN}${path}`;
  return path.startsWith('/') && !path.startsWith('//') ? `${BASE_PATH}${path}` : path;
};

/** Tailwind klasslarini shartli birlashtirish */
export const cn = (...inputs: ClassValue[]) => clsx(inputs);

/** 32000 -> "32 000" */
export const formatPrice = (amount: number) =>
  String(Math.round(amount)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

/** Chegirma foizi: 38000 -> 32000 = 16 */
export const discountPercent = (price: number, oldPrice: number | null) =>
  oldPrice && oldPrice > price ? Math.round(((oldPrice - price) / oldPrice) * 100) : 0;

/** { uz, ru } dan joriy tildagi qiymatni olish */
export const pick = <T>(value: Localized<T> | null | undefined, lang: Lang): T =>
  // Eski API javobida maydon bo'lmasligi mumkin (masalan, unit) — bo'sh qiymat qaytaramiz
  (value ? (value[lang] ?? value.ru ?? value.uz) : '') as T;

// Brauzerlarda o'zbekcha sana ma'lumotlari to'liq emas, shuning uchun oy nomlari qo'lda
const MONTHS: Record<Lang, string[]> = {
  uz: ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'],
  ru: ['янв.', 'февр.', 'марта', 'апр.', 'мая', 'июня', 'июля', 'авг.', 'сент.', 'окт.', 'нояб.', 'дек.'],
};

/** "16-oktabr, 02:46" | "16 окт., 02:46" */
export const formatDate = (iso: string, lang: Lang) => {
  const date = new Date(iso);
  const time = `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  const month = MONTHS[lang][date.getMonth()];
  return lang === 'ru' ? `${date.getDate()} ${month}, ${time}` : `${date.getDate()}-${month}, ${time}`;
};

/** Matnni nusxalash: Clipboard API, bo'lmasa (eski Android WebView) — yashirin textarea orqali */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand('copy');
      area.remove();
      return ok;
    } catch {
      return false;
    }
  }
}
