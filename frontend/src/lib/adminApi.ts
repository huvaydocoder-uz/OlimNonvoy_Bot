/**
 * Admin panel API klienti: parol bilan kirish -> token (localStorage) -> "Authorization: Bearer <token>".
 */
import { at } from '@/lib/adminLang';
import type { Category, Localized, OrderLine, OrderStatus, PaymentMethod, PaymentStatus } from '@/types';
import { brand } from '@/config/brand';

const API_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api').replace(/\/$/, '');
const TOKEN_KEY = `${brand.id}-admin-token`;

export interface AdminProduct {
  id: number;
  slug: string;
  category: Category;
  name: Localized;
  description: Localized;
  ingredients: Localized<string[]>;
  price: number;
  oldPrice: number | null;
  unit: Localized;
  image: string | null;
  isUpsell: boolean;
  isActive: boolean;
  sortOrder: number;
}

/** Saqlash uchun yuboriladigan maydonlar (backend: parseProduct) */
export interface ProductInput {
  category: Category;
  nameRu: string;
  nameUz: string;
  descriptionRu: string;
  descriptionUz: string;
  ingredientsRu: string[];
  ingredientsUz: string[];
  price: number | null;
  oldPrice: number | null;
  unitRu: string;
  unitUz: string;
  image: string | null;
  isActive: boolean;
  isUpsell: boolean;
  sortOrder: number;
}

export interface AdminOrder {
  id: number;
  items: OrderLine[];
  subtotal: number;
  bumpPrice: number;
  total: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  /** Kartaga o'tkazma: mijoz chek yuborgan */
  hasReceipt?: boolean;
  status: OrderStatus;
  address: string;
  latitude: number | null;
  longitude: number | null;
  phone: string | null;
  comment: string | null;
  createdAt: string;
  next: OrderStatus[];
  customer: { name: string | null; username: string | null; telegramId: string } | null;
}

export interface AdminStats {
  days: number;
  summary: {
    orders: number;
    cancelled: number;
    revenue: number;
    averageCheck: number;
    customers: number;
    previousOrders: number;
    previousRevenue: number;
    todayOrders: number;
    todayRevenue: number;
    pending: number;
    totalUsers: number;
    newUsers: number;
  };
  daily: { date: string; orders: number; revenue: number }[];
  statuses: Partial<Record<OrderStatus, number>>;
  /** name — ruscha, nameUz — o'zbekcha nom */
  topProducts: { productId: number; name: string; nameUz?: string | null; quantity: number; revenue: number }[];
}

/** To'lov kartasi: number — 16 raqam (bo'shliqsiz) */
export interface ShopCard {
  number: string;
  holder: string;
  bank: string;
  type: 'uzcard' | 'humo' | 'visa';
}

export interface ShopSettings {
  /** Kartaga o'tkazma uchun kartalar, 3 tagacha. Bo'sh — "Karta orqali" usuli o'chiq */
  cards: ShopCard[];
}

export class AdminApiError extends Error {
  constructor(
    public code: string,
    public status: number,
    public field?: string,
  ) {
    super(code);
  }
}

export const tokenStore = {
  get: () => {
    try {
      return localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  },
  set: (token: string | null) => {
    try {
      if (token) localStorage.setItem(TOKEN_KEY, token);
      else localStorage.removeItem(TOKEN_KEY);
    } catch {
      /* xususiy rejim — token faqat shu sahifa uchun */
    }
  },
};

/** Token eskirsa yoki parol almashtirilsa — kirish ekraniga qaytarish uchun */
let onUnauthorized: (() => void) | null = null;
export const setUnauthorizedHandler = (handler: (() => void) | null) => {
  onUnauthorized = handler;
};

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (typeof init.body === 'string') headers.set('Content-Type', 'application/json');
  const token = tokenStore.get();
  if (token) headers.set('Authorization', `Bearer ${token}`);

  let response: Response;
  try {
    response = await fetch(`${API_URL}/admin${path}`, { ...init, headers });
  } catch {
    throw new AdminApiError('NETWORK', 0);
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401 && path !== '/login' && path !== '/telegram') onUnauthorized?.();
    throw new AdminApiError(data.error || 'generic', response.status, data.field);
  }
  return data as T;
}

const json = (method: string, body: unknown): RequestInit => ({ method, body: JSON.stringify(body) });

export const adminApi = {
  info: () => request<{ passwordEnabled: boolean; telegramEnabled: boolean; botUsername: string | null }>('/info'),
  /** Telegram ichida parolsiz kirish — Telegram imzolagan initData */
  telegramLogin: (initData: string) => request<{ token: string; name: string | null }>('/telegram', json('POST', { initData })),
  login: (password: string) => request<{ token: string }>('/login', json('POST', { password })),

  getProducts: () => request<{ products: AdminProduct[]; categories: string[] }>('/products'),
  createProduct: (input: Partial<ProductInput>) =>
    request<{ product: AdminProduct }>('/products', json('POST', input)).then((res) => res.product),
  updateProduct: (id: number, input: Partial<ProductInput>) =>
    request<{ product: AdminProduct }>(`/products/${id}`, json('PATCH', input)).then((res) => res.product),
  deleteProduct: (id: number) => request<{ ok: true }>(`/products/${id}`, { method: 'DELETE' }),

  uploadImage: (blob: Blob) =>
    request<{ path: string }>('/images', { method: 'POST', body: blob, headers: { 'Content-Type': blob.type } }).then(
      (res) => res.path,
    ),

  getOrders: (params: { status?: OrderStatus; offset?: number; limit?: number }) => {
    const query = new URLSearchParams();
    if (params.status) query.set('status', params.status);
    if (params.offset) query.set('offset', String(params.offset));
    query.set('limit', String(params.limit ?? 20));
    return request<{ orders: AdminOrder[]; total: number }>(`/orders?${query}`);
  },
  updateOrderStatus: (id: number, status: OrderStatus) =>
    request<{ order: AdminOrder }>(`/orders/${id}`, json('PATCH', { status })).then((res) => res.order),

  getStats: (days: number) => request<AdminStats>(`/stats?days=${days}`),

  /** Kartaga o'tkazma chekini tasdiqlash / rad etish (mijozga Telegram'da xabar boradi) */
  reviewPayment: (id: number, approve: boolean) =>
    request<{ order: AdminOrder }>(`/orders/${id}/payment`, json('PATCH', { approve })).then((res) => res.order),
  /** Chek rasmi (token bilan) — <img> uchun obyekt URL */
  receiptUrl: async (id: number) => {
    const token = tokenStore.get();
    const response = await fetch(`${API_URL}/admin/orders/${id}/receipt`, { headers: token ? { Authorization: `Bearer ${token}` } : {} }).catch(() => {
      throw new AdminApiError('NETWORK', 0);
    });
    if (!response.ok) throw new AdminApiError('RECEIPT_UNAVAILABLE', response.status);
    return URL.createObjectURL(await response.blob());
  },

  getSettings: () => request<{ settings: ShopSettings }>('/settings').then((res) => res.settings),
  saveSettings: (settings: Partial<ShopSettings>) =>
    request<{ settings: ShopSettings }>('/settings', json('PUT', settings)).then((res) => res.settings),
};

/** Xato kodlari — admin uchun tushunarli matn */
export function adminErrorText(error: unknown): string {
  const code = error instanceof AdminApiError ? error.code : 'generic';
  const messages: Record<string, string> = {
    WRONG_PASSWORD: at('Неверный пароль', "Parol noto'g'ri"),
    TOO_MANY_ATTEMPTS: at('Слишком много попыток. Подождите 15 минут.', "Juda ko'p urinish. 15 daqiqa kuting."),
    PASSWORD_DISABLED: at('Вход по паролю выключен — откройте панель через бота командой /admin.', "Parol bilan kirish o'chirilgan — panelni botda /admin buyrug'i bilan oching."),
    NOT_ADMIN: at('Нет доступа: админ-панель открывается только у владельца магазина.', "Ruxsat yo'q: admin panel faqat do'kon egasi va adminlarga ochiladi."),
    NO_ADMIN_CHAT: at('Владелец магазина не настроен на сервере.', "Serverda do'kon egasi sozlanmagan."),
    INVALID_INIT_DATA: at('Telegram не подтвердил вход. Закройте панель и откройте снова через /admin.', 'Telegram kirishni tasdiqlamadi. Panelni yoping va /admin orqali qayta oching.'),
    NOT_FOUND: at('Сервер ещё не обновлён — подождите немного и повторите.', "Server hali yangilanmagan — biroz kutib qayta urinib ko'ring."),
    NETWORK: at('Нет связи с сервером. Проверьте интернет и повторите.', "Server bilan aloqa yo'q. Internetni tekshirib, qayta urinib ko'ring."),
    UNAUTHORIZED: at('Сессия истекла — войдите снова.', 'Sessiya tugadi — qayta kiring.'),
    REQUIRED: at('Заполните обязательное поле', "Majburiy maydonni to'ldiring"),
    INVALID_PRICE: at('Цена должна быть целым числом в сумах', "Narx so'mda butun son bo'lishi kerak"),
    INVALID_CATEGORY: at('Выберите категорию', 'Kategoriyani tanlang'),
    INVALID_IMAGE: at('Не удалось загрузить фото (JPEG, PNG или WebP, до 3 МБ)', 'Rasm yuklanmadi (JPEG, PNG yoki WebP, 3 MB gacha)'),
    TOO_LONG: at('Слишком длинный текст', 'Matn juda uzun'),
    INVALID_STATUS: at('Статус уже изменён — обновите список', "Holat allaqachon o'zgargan — ro'yxatni yangilang"),
    INVALID_CARD: at('Номер карты — 16 цифр', 'Karta raqami — 16 ta raqam'),
    DUPLICATE_CARD: at('Эта карта уже добавлена', "Bu karta allaqachon qo'shilgan"),
    TOO_MANY_CARDS: at('Можно добавить не больше 3 карт', "3 tadan ortiq karta qo'shib bo'lmaydi"),
    INVALID_CARD_TYPE: at('Выберите тип карты: Uzcard, Humo или Visa', 'Karta turini tanlang: Uzcard, Humo yoki Visa'),
    RECEIPT_UNAVAILABLE: at('Не удалось загрузить чек', 'Chek yuklanmadi'),
    NOT_CARD_PAYMENT: at('Этот заказ не оплачивается картой', "Bu buyurtma karta orqali to'lanmaydi"),
  };
  return messages[code] ?? at('Что-то пошло не так. Попробуйте ещё раз.', "Nimadir xato ketdi. Qayta urinib ko'ring.");
}
