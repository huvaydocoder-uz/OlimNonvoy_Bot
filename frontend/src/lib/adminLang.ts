/**
 * Admin panel tili (RU / UZ). Standart — o'zbek tili,
 * admin sarlavhadagi "РУС / UZB" tugmasi bilan almashtiradi (shu qurilmada eslab qolinadi).
 *
 * Matnlar komponentlarning o'zida juft yoziladi: at('Сохранить', 'Saqlash').
 * Til almashganda AdminApp butun panelni qayta chizadi (key={lang}), shuning uchun at() oddiy funksiya.
 */
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { brand, storageKey } from '@/config/brand';
import type { Lang } from '@/types';

interface AdminLangState {
  lang: Lang;
  setLang: (lang: Lang) => void;
}

export const useAdminLang = create<AdminLangState>()(
  persist(
    (set) => ({
      lang: brand.defaultLang,
      setLang: (lang) => set({ lang }),
    }),
    { name: storageKey('admin-lang'), storage: createJSONStorage(() => localStorage) },
  ),
);

export const adminLang = (): Lang => useAdminLang.getState().lang;

/** Joriy admin tilidagi matn */
export const at = (ru: string, uz: string) => (adminLang() === 'uz' ? uz : ru);
