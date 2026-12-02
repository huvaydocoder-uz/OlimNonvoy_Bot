'use client';

/**
 * Admin panel (sayt, telefon uchun moslashgan): Statistika · Mahsulotlar · Buyurtmalar · Sozlamalar.
 * Kirish — parolsiz: Telegram ichida ochilganda (botda /admin) avtomatik, Telegram tasdig'i bilan.
 */
import { useEffect, useState } from 'react';
import { brand } from '@/config/brand';
import { BarChart3, ClipboardList, LogOut, Package, Settings, type LucideIcon } from 'lucide-react';
import { Logo } from '@/components/layout/Header';
import { adminApi, adminErrorText, setUnauthorizedHandler, tokenStore } from '@/lib/adminApi';
import { at, useAdminLang } from '@/lib/adminLang';
import { cn } from '@/lib/utils';
import { AdminToastProvider } from './adminUi';
import { LoginScreen } from './LoginScreen';
import { OrdersView } from './OrdersView';
import { ProductsView } from './ProductsView';
import { SettingsView } from './SettingsView';
import { StatsView } from './StatsView';

type Tab = 'stats' | 'products' | 'orders' | 'settings';
const TAB_KEY = `${brand.id}-admin-tab`;

const TABS: { id: Tab; label: string; icon: LucideIcon }[] = [
  { id: 'stats', get label() { return at('Статистика', 'Statistika'); }, icon: BarChart3 },
  { id: 'products', get label() { return at('Товары', 'Mahsulotlar'); }, icon: Package },
  { id: 'orders', get label() { return at('Заказы', 'Buyurtmalar'); }, icon: ClipboardList },
  { id: 'settings', get label() { return at('Настройки', 'Sozlamalar'); }, icon: Settings },
];

const isTab = (value: unknown): value is Tab => TABS.some((tab) => tab.id === value);

export function AdminApp() {
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [tab, setTab] = useState<Tab>('stats');
  const [telegramError, setTelegramError] = useState<string>();
  const [inTelegram, setInTelegram] = useState(false);
  // Til almashganda butun panel shu tilda qayta chiziladi (key={lang})
  const lang = useAdminLang((state) => state.lang);
  const setLang = useAdminLang((state) => state.setLang);

  useEffect(() => {
    // Telegram ichida: Telegram imzolagan initData bilan avtomatik kirish (parolsiz)
    const initData = window.Telegram?.WebApp?.initData;
    if (initData) {
      setInTelegram(true);
      adminApi
        .telegramLogin(initData)
        .then(({ token }) => {
          tokenStore.set(token);
          setAuthed(true);
        })
        .catch((error) => {
          tokenStore.set(null);
          setTelegramError(adminErrorText(error));
          setAuthed(false);
        });
    } else {
      setAuthed(Boolean(tokenStore.get()));
    }
    try {
      const saved = localStorage.getItem(TAB_KEY);
      if (isTab(saved)) setTab(saved);
    } catch {
      /* ignore */
    }
    setUnauthorizedHandler(() => {
      tokenStore.set(null);
      setAuthed(false);
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  const selectTab = (next: Tab) => {
    setTab(next);
    window.scrollTo({ top: 0 });
    try {
      localStorage.setItem(TAB_KEY, next);
    } catch {
      /* ignore */
    }
  };

  const logout = () => {
    tokenStore.set(null);
    setAuthed(false);
  };

  if (authed === null) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-ground">
        <Logo size="lg" className="animate-pulse" />
      </div>
    );
  }

  return (
    <AdminToastProvider key={lang}>
      {!authed ? (
        <LoginScreen onLogin={() => setAuthed(true)} telegramError={telegramError} />
      ) : (
        <div className="min-h-dvh bg-ground text-ink">
          <header className="sticky top-(--app-top) z-30 border-b border-line bg-ground/95 backdrop-blur">
            <div className="mx-auto flex h-14 max-w-2xl items-center justify-between px-4">
              <span className="flex min-w-0 items-center gap-2">
                <Logo className="whitespace-nowrap" />
                <span className="rounded-full bg-brand-soft px-2 py-0.5 text-[12px] font-semibold text-brand-ink">{at('Админ', 'Admin')}</span>
              </span>
              <span className="flex items-center gap-1">
              <div role="radiogroup" aria-label={at('Язык', 'Til')} className="flex rounded-full bg-tile p-0.5 text-[12px] font-semibold">
                {(['uz', 'ru'] as const).map((code) => (
                  <button
                    key={code}
                    type="button"
                    role="radio"
                    aria-checked={lang === code}
                    onClick={() => setLang(code)}
                    className={cn('h-8 rounded-full px-2.5', lang === code ? 'bg-surface text-ink shadow-(--shadow-thumb)' : 'text-ink-2')}
                  >
                    {code === 'uz' ? 'UZB' : 'РУС'}
                  </button>
                ))}
              </div>
              {!inTelegram && (
                <button
                  type="button"
                  onClick={logout}
                  aria-label={at('Выйти', 'Chiqish')}
                  title={at('Выйти', 'Chiqish')}
                  className="flex size-10 items-center justify-center rounded-[12px] text-ink-2 hover:bg-tile"
                >
                  <LogOut size={18} />
                </button>
              )}
              </span>
            </div>
          </header>

          <main className="mx-auto max-w-2xl px-4 pt-4 pb-32">
            {tab === 'stats' && <StatsView onOpenOrders={() => selectTab('orders')} />}
            {tab === 'products' && <ProductsView />}
            {tab === 'orders' && <OrdersView />}
            {tab === 'settings' && <SettingsView />}
          </main>

          <nav aria-label={at('Разделы', "Bo'limlar")} className="fixed inset-x-0 bottom-0 z-40">
            <ul className="mx-auto grid max-w-2xl grid-cols-4 border-t border-line bg-surface px-2 pt-1.5 pb-safe">
              {TABS.map(({ id, label, icon: Icon }) => {
                const active = tab === id;
                return (
                  <li key={id}>
                    <button
                      type="button"
                      onClick={() => selectTab(id)}
                      aria-current={active ? 'page' : undefined}
                      className={cn(
                        'flex w-full flex-col items-center gap-1 rounded-[12px] py-1.5 text-[11px] font-medium transition-colors duration-200',
                        active ? 'text-ink' : 'text-ink-2',
                      )}
                    >
                      <Icon size={24} strokeWidth={active ? 2.1 : 1.75} />
                      {label}
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>
        </div>
      )}
    </AdminToastProvider>
  );
}
