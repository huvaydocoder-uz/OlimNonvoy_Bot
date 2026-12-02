import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { brand } from '@/config/brand';

export const metadata: Metadata = {
  title: `${brand.name} — ${brand.defaultLang === 'uz' ? 'Admin panel' : 'Админ-панель'}`,
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: { children: ReactNode }) {
  return children;
}
