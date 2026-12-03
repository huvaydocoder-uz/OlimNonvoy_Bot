# 🍞 Non Muqaddas — Telegram bot + Mini App

Non Muqaddas (Toshkent) uchun Telegram bot va Telegram Mini App: tandir noni katalogi, savatcha, xaritada manzil,
naqd yoki kartaga o'tkazma bilan buyurtma, admin panel. Standart til — o'zbek (foydalanuvchi rus tiliga o'tishi mumkin).

- Bot: [@non_muqaddas_bot](https://t.me/non_muqaddas_bot)
- Mini App: https://olim-nonvoy.vercel.app
- API: https://olim-nonvoy-api.vercel.app

| Qism | Texnologiyalar | Papka |
|---|---|---|
| Bot + REST API | Node.js 22, Telegraf, Express, Sequelize, PostgreSQL (Neon) | [`backend/`](backend) |
| Mini App | Next.js 16 (App Router), TypeScript, Tailwind CSS v4, Zustand, MapLibre | [`frontend/`](frontend) |

## Imkoniyatlar

**Bot**
- `/start` — o'zbekcha xush kelibsiz xabari va "🍞 Katalog" tugmasi; `/lang` — tilni o'zgartirish
- Buyurtmalarim, aloqa, telefon raqamni yuborish
- Har bir yangi buyurtma adminlarga yuboriladi: mijoz, telefon, manzil (xaritada), mahsulotlar, summa
- Admin tugmalari: ✅ Qabul qilish → 🚴 Yo'lga chiqdi → 🏁 Yetkazildi / ❌ Bekor qilish (mijozga uning tilida xabar)
- Kartaga o'tkazma: mijoz chek skrinshotini botga yuboradi, admin "To'landi" / "Rad etish" bosadi

**Admin** — botda `/admin` → parol (`ADMIN_PASSWORD`). To'g'ri parol kiritgan foydalanuvchi admin bo'ladi,
buyurtmalarni oladi va admin panelni Telegram ichida ochadi; `/logout` — chiqish.
- Statistika, mahsulotlar (narx, rasm, tavsif RU/UZ, yashirish), buyurtmalar, **Sozlamalar → to'lov kartasi**

**Mini App** — bosh sahifa (stories, katalog), qidiruv, mahsulot kartasi, savatcha, xaritada manzil tanlash,
buyurtmalar tarixi, profil. Telegram to'liq ekran rejimiga ("Open" tugmasi) moslashgan.

## Brendni o'zgartirish
- Bot nomi, tavsifi va qisqa tavsifi — faqat @BotFather'da (kod ularga tegmaydi)
- Mahsulotlar (birinchi ishga tushishda bazaga yoziladi), kontaktlar — `backend/src/brands/olim.js`
- Ranglar, rasmlar, stories — `frontend/src/config/brands/olim.ts`, rasmlar `frontend/public/brands/olim/`
- Matnlar — `backend/src/locales/*.json`, `frontend/src/locales/*.json`
- Ishga tushgandan keyin narx/rasm/mahsulotlarni admin paneldan o'zgartirish qulayroq

## Lokal ishga tushirish
```bash
# 1) Backend
cd backend
cp .env.example .env        # BOT_TOKEN, DATABASE_URL, WEBAPP_URL, ADMIN_PASSWORD ni to'ldiring
npm install
npm run dev                 # http://localhost:4000/api/health

# 2) Mini App
cd ../frontend
cp .env.example .env.local  # NEXT_PUBLIC_API_URL=http://localhost:4000/api
npm install
npm run dev                 # http://localhost:3000
```
Telegramsiz brauzerda sinash uchun: backend `ALLOW_DEV_AUTH=true`, frontend `NEXT_PUBLIC_DEV_AUTH=true` (faqat lokal).
Jadvallar birinchi ishga tushishda avtomatik yaratiladi (`backend/src/database/schema.sql` — ma'lumot uchun).

## Vercel'ga joylash (hozirgi holat)
Ikki loyiha, ikkalasi ham shu repo'dan:

**1. API — Root Directory: `backend`** (Framework: Other; `backend/vercel.json` hammasini `api/index.js` ga yo'naltiradi)

| O'zgaruvchi | Qiymat |
|---|---|
| `NODE_ENV` | `production` |
| `BRAND` | `olim` |
| `BOT_TOKEN` | @BotFather tokeni |
| `DATABASE_URL` | Neon PostgreSQL manzili |
| `WEBAPP_URL` | `https://olim-nonvoy.vercel.app` |
| `CORS_ORIGINS` | `https://olim-nonvoy.vercel.app` |
| `ADMIN_PASSWORD` | admin paroli (Sensitive) |
| `ADMIN_LANGUAGE` | `uz` |

Webhook production deploy'da avtomatik o'rnatiladi (`/telegram/webhook`), bot menyusi va buyruqlari ham.

**2. Mini App — Root Directory: `frontend`** (Framework: Next.js)

| O'zgaruvchi | Qiymat |
|---|---|
| `NEXT_PUBLIC_BRAND` | `olim` |
| `NEXT_PUBLIC_API_URL` | `https://olim-nonvoy-api.vercel.app/api` |
| `NEXT_PUBLIC_DEV_AUTH` | `false` |

**BotFather:** `/mybots` → bot → Bot Settings → Configure Mini App → Enable → `https://olim-nonvoy.vercel.app`
(bot ro'yxatidagi "Open" tugmasi uchun).

Boshqa server (VPS, Render, Docker): `backend/Dockerfile`; `WEBHOOK_DOMAIN` bo'sh bo'lsa bot long polling rejimida ishlaydi.

## Xavfsizlik
- `.env` fayllari repo'ga qo'shilmaydi; tokenlar va parollar faqat Vercel Environment Variables'da
- Mini App so'rovlari Telegram `initData` imzosi bilan tekshiriladi; admin API — sessiya tokeni bilan

## Admin panel tili
Admin panel standart holatda o'zbekcha; sarlavhadagi **UZB / РУС** tugmasi bilan almashtiriladi (qurilmada eslab qolinadi).
Mahsulot nomini faqat o'zbekcha kiritish mumkin — ruscha nom bo'sh bo'lsa, o'zbekchasi ishlatiladi.
