-- ============================================================
--  Fast Delivery — PostgreSQL sxemasi (1-bosqich)
--  Sequelize modellari (src/models) bilan bir xil tuzilma.
--  Qo'lda ishga tushirish:  psql "$DATABASE_URL" -f src/database/schema.sql
--  Yoki ORM orqali:         npm run db:sync
-- ============================================================

DO $$ BEGIN
  CREATE TYPE enum_users_language AS ENUM ('uz', 'ru');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE enum_orders_payment_method AS ENUM ('cash', 'card', 'payme_click');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE enum_orders_payment_status AS ENUM ('pending', 'paid', 'failed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE enum_orders_status AS ENUM ('new', 'confirmed', 'delivering', 'completed', 'cancelled');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ---------- Foydalanuvchilar / Пользователи ----------
CREATE TABLE IF NOT EXISTS users (
  id           SERIAL PRIMARY KEY,
  telegram_id  BIGINT       NOT NULL UNIQUE,
  first_name   VARCHAR(255),
  last_name    VARCHAR(255),
  username     VARCHAR(255),
  language     enum_users_language,          -- NULL = hali tanlanmagan
  phone        VARCHAR(32),
  address      TEXT,
  latitude     DOUBLE PRECISION,             -- oxirgi yetkazish nuqtasi
  longitude    DOUBLE PRECISION,
  is_blocked   BOOLEAN      NOT NULL DEFAULT FALSE,
  created_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- ---------- Mahsulotlar / Товары ----------
CREATE TABLE IF NOT EXISTS products (
  id              SERIAL PRIMARY KEY,
  slug            VARCHAR(100)  NOT NULL UNIQUE,
  category        VARCHAR(50)   NOT NULL,                      -- smoked | salmon | delicacy | caviar
  name_uz         VARCHAR(255)  NOT NULL,
  name_ru         VARCHAR(255)  NOT NULL,
  description_uz  TEXT,
  description_ru  TEXT,
  ingredients_uz  JSONB         NOT NULL DEFAULT '[]',
  ingredients_ru  JSONB         NOT NULL DEFAULT '[]',
  price           INTEGER       NOT NULL CHECK (price >= 0),   -- so'mda
  old_price       INTEGER       CHECK (old_price >= 0),        -- chizilgan eski narx
  unit_uz         VARCHAR(30),                                 -- "1 kg", "100 g", "4 dona"
  unit_ru         VARCHAR(30),                                 -- "1 кг", "100 г", "4 шт"
  image           VARCHAR(500),
  is_active       BOOLEAN       NOT NULL DEFAULT TRUE,
  is_upsell       BOOLEAN       NOT NULL DEFAULT FALSE,        -- Order Bump mahsuloti
  sort_order      INTEGER       NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS products_category_active ON products (category, is_active);

-- ---------- Buyurtmalar / Заказы ----------
-- items: buyurtma paytidagi narx va nomlarning "snapshot"i (keyin narx o'zgarsa ham tarix buzilmaydi)
--   [{ "productId": 1, "nameUz": "...", "nameRu": "...", "unitUz": "1 kg", "unitRu": "1 кг", "price": 350000, "quantity": 2 }]
CREATE TABLE IF NOT EXISTS orders (
  id                  SERIAL PRIMARY KEY,
  user_id             INTEGER      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  items               JSONB        NOT NULL,
  subtotal            INTEGER      NOT NULL,
  bump_product_id     INTEGER      REFERENCES products (id) ON DELETE SET NULL,
  bump_price          INTEGER      NOT NULL DEFAULT 0,
  total               INTEGER      NOT NULL,
  payment_method      enum_orders_payment_method NOT NULL,
  payment_status      enum_orders_payment_status NOT NULL DEFAULT 'pending',
  status              enum_orders_status         NOT NULL DEFAULT 'new',
  address             TEXT         NOT NULL,
  latitude            DOUBLE PRECISION,                     -- xaritadan tanlangan nuqta
  longitude           DOUBLE PRECISION,
  phone               VARCHAR(32),
  comment             TEXT,
  payment_charge_id   VARCHAR(255),
  receipt_file_id     VARCHAR(255),                         -- kartaga o'tkazma: mijoz yuborgan chek (Telegram file_id)
  created_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS orders_user_id ON orders (user_id);
CREATE INDEX IF NOT EXISTS orders_status ON orders (status);
CREATE INDEX IF NOT EXISTS orders_created_at ON orders (created_at);

-- ---------- Admin yuklagan rasmlar / Фото из админки ----------
-- Render bepul tarifida disk vaqtinchalik, shuning uchun rasmlar bazada (siqilgan JPEG, ~100 KB)
CREATE TABLE IF NOT EXISTS images (
  id          UUID         PRIMARY KEY,
  mime_type   VARCHAR(50)  NOT NULL,
  size        INTEGER      NOT NULL,
  data        BYTEA        NOT NULL,
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- Mavjud bazani yangilash (kartaga o'tkazma)
ALTER TYPE enum_orders_payment_method ADD VALUE IF NOT EXISTS 'card';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS receipt_file_id VARCHAR(255);

-- ---------- Do'kon sozlamalari (admin panel): to'lov kartasi va h.k. ----------
CREATE TABLE IF NOT EXISTS settings (
  key         VARCHAR(100) PRIMARY KEY,
  value       TEXT,
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- Parol bilan kirgan adminlar (botda /admin)
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_admin BOOLEAN NOT NULL DEFAULT false;
