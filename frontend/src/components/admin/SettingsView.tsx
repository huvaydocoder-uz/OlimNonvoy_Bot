'use client';

/**
 * Sozlamalar: kartaga o'tkazma uchun nonvoy kartalari — 3 tagacha (Uzcard / Humo / Visa).
 * Har bir karta mijozga qanday ko'rinishi (NON MUQADDAS plastik karta) shu yerning o'zida ko'rinib turadi.
 * Kamida bitta karta saqlansa — Mini App'da "Karta orqali" to'lov usuli paydo bo'ladi; hammasi o'chirilsa — yashiriladi.
 */
import { at } from '@/lib/adminLang';
import { useEffect, useState } from 'react';
import { CreditCard, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { PlasticCard } from '@/components/features/PaymentCardView';
import { AdminApiError, adminApi, adminErrorText, type ShopCard } from '@/lib/adminApi';
import { cn } from '@/lib/utils';
import { ListSkeleton, useAdminToast } from './adminUi';

const MAX_CARDS = 3;
const TYPES: { id: ShopCard['type']; label: string }[] = [
  { id: 'uzcard', label: 'Uzcard' },
  { id: 'humo', label: 'Humo' },
  { id: 'visa', label: 'Visa' },
];

/** Formadagi karta: number — "8600 1234 ..." ko'rinishida; typeTouched — turi qo'lda tanlanganmi */
type DraftCard = ShopCard & { key: string; typeTouched: boolean };

const digitsOf = (value: string) => value.replace(/\D/g, '').slice(0, 16);
const formatCard = (value: string) => digitsOf(value).replace(/(\d{4})(?=\d)/g, '$1 ');

/** Karta turi raqamning boshidan: 9860 — Humo, 4 — Visa, qolgani — Uzcard */
const detectType = (number: string): ShopCard['type'] => {
  const digits = digitsOf(number);
  if (digits.startsWith('9860')) return 'humo';
  if (digits.startsWith('4')) return 'visa';
  return 'uzcard';
};

let keySeq = 0;
const toDraft = (card: ShopCard): DraftCard => ({ ...card, number: formatCard(card.number), key: `c${++keySeq}`, typeTouched: true });
const emptyDraft = (): DraftCard => ({ number: '', holder: '', bank: '', type: 'uzcard', key: `c${++keySeq}`, typeTouched: false });

export function SettingsView() {
  const toast = useAdminToast();
  const [cards, setCards] = useState<DraftCard[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    adminApi
      .getSettings()
      .then((settings) => setCards((settings.cards ?? []).map(toDraft)))
      .catch((err) => {
        toast(adminErrorText(err), 'error');
        setCards([]);
      });
  }, [toast]);

  if (!cards) return <ListSkeleton rows={2} height="h-40" />;

  const savedCount = cards.filter((card) => digitsOf(card.number).length === 16).length;

  const update = (index: number, patch: Partial<DraftCard>) => {
    setCards(cards.map((card, i) => (i === index ? { ...card, ...patch } : card)));
    setErrors({});
  };

  const remove = (index: number) => {
    setCards(cards.filter((_, i) => i !== index));
    setErrors({});
  };

  const save = async () => {
    // Bo'sh qoldirilgan yangi kartalar e'tiborga olinmaydi
    const filled = cards.filter((card) => digitsOf(card.number) || card.holder.trim() || card.bank.trim());
    const nextErrors: Record<string, string> = {};
    filled.forEach((card) => {
      if (digitsOf(card.number).length !== 16) nextErrors[card.key] = at('Номер карты — 16 цифр', 'Karta raqami — 16 ta raqam');
    });
    const numbers = filled.map((card) => digitsOf(card.number));
    filled.forEach((card, index) => {
      if (!nextErrors[card.key] && numbers.indexOf(numbers[index]) !== index) {
        nextErrors[card.key] = at('Эта карта уже добавлена', "Bu karta allaqachon qo'shilgan");
      }
    });
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors);
      return;
    }

    setSaving(true);
    try {
      const saved = await adminApi.saveSettings({
        cards: filled.map(({ number, holder, bank, type }) => ({ number: digitsOf(number), holder: holder.trim(), bank: bank.trim(), type })),
      });
      setCards(saved.cards.map(toDraft));
      toast(
        saved.cards.length
          ? at(`Сохранено карт: ${saved.cards.length} — оплата картой включена`, `${saved.cards.length} ta karta saqlandi — karta orqali to'lov yoqildi`)
          : at('Оплата картой выключена', "Karta orqali to'lov o'chirildi"),
      );
    } catch (err) {
      // Server qaysi kartada xato borligini aytadi: "cards.1.number"
      const match = err instanceof AdminApiError ? /^cards\.(\d+)/.exec(err.field ?? '') : null;
      const target = match ? filled[Number(match[1])] : undefined;
      if (target) setErrors({ [target.key]: adminErrorText(err) });
      toast(adminErrorText(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-3">
      <h1 className="text-[24px] font-semibold tracking-[-0.02em]">{at('Настройки', 'Sozlamalar')}</h1>

      <section className="rounded-[20px] bg-surface p-4">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-[12px] bg-brand-soft text-brand-ink">
            <CreditCard size={20} />
          </span>
          <div>
            <h2 className="text-[17px] font-semibold">{at('Оплата картой (перевод)', "Karta orqali to'lov (o'tkazma)")}</h2>
            <p className="mt-0.5 text-[13px] text-ink-2">
              {at(
                'До 3 карт (Uzcard, Humo, Visa). Покупатель видит их в приложении, переводит сумму на любую и загружает чек — он придёт вам в Telegram с кнопками «Подтвердить / Отклонить».',
                "3 tagacha karta (Uzcard, Humo, Visa). Mijoz ularni ilovada ko'radi, istalgan biriga o'tkazadi va chekni yuklaydi — chek sizga Telegram'da «Tasdiqlash / Rad etish» tugmalari bilan keladi.",
              )}
            </p>
          </div>
        </div>

        <p
          className={cn(
            'mt-3 rounded-[12px] px-3 py-2 text-[13px] font-medium',
            savedCount ? 'bg-brand-soft text-brand-ink' : 'bg-tile text-ink-2',
          )}
        >
          {savedCount
            ? at(`✓ Включено — карт: ${savedCount} из ${MAX_CARDS}`, `✓ Yoqilgan — ${savedCount} / ${MAX_CARDS} ta karta`)
            : at('Выключено — добавьте карту, чтобы включить', "O'chirilgan — yoqish uchun karta qo'shing")}
        </p>
      </section>

      {cards.map((card, index) => (
        <section key={card.key} className="rounded-[20px] bg-surface p-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-[16px] font-semibold">{at(`Карта ${index + 1}`, `${index + 1}-karta`)}</h3>
            <button
              type="button"
              onClick={() => remove(index)}
              className="flex h-9 items-center gap-1.5 rounded-[10px] px-2.5 text-[13px] font-medium text-sale transition-colors hover:bg-sale/10"
            >
              <Trash2 size={16} />
              {at('Удалить', "O'chirish")}
            </button>
          </div>

          {/* Mijoz ko'radigan ko'rinish */}
          <PlasticCard
            className="mx-auto mt-3 max-w-[340px]"
            index={index}
            card={{
              // Hali kiritilmagan raqamlar o'rnida "•"
              number: digitsOf(card.number).padEnd(16, '•'),
              holder: card.holder,
              bank: card.bank,
              type: card.type,
            }}
          />

          <div className="mt-4 space-y-3">
            <div>
              <span className="mb-1.5 block text-[13px] font-medium text-ink-2">{at('Тип карты', 'Karta turi')}</span>
              <div className="grid grid-cols-3 gap-1 rounded-[14px] bg-tile p-1" role="radiogroup" aria-label={at('Тип карты', 'Karta turi')}>
                {TYPES.map((type) => (
                  <button
                    key={type.id}
                    type="button"
                    role="radio"
                    aria-checked={card.type === type.id}
                    onClick={() => update(index, { type: type.id, typeTouched: true })}
                    className={cn(
                      'h-10 rounded-[11px] text-[14px] font-semibold transition-colors duration-200',
                      card.type === type.id ? 'bg-surface text-ink shadow-thumb' : 'text-ink-2',
                    )}
                  >
                    {type.label}
                  </button>
                ))}
              </div>
            </div>
            <Input
              id={`card-number-${card.key}`}
              label={at('Номер карты', 'Karta raqami')}
              inputMode="numeric"
              autoComplete="off"
              placeholder="8600 0000 0000 0000"
              value={card.number}
              error={errors[card.key]}
              onChange={(event) => {
                const number = formatCard(event.target.value);
                update(index, { number, ...(card.typeTouched ? {} : { type: detectType(number) }) });
              }}
              className="price tracking-[0.04em]"
            />
            <Input
              id={`card-holder-${card.key}`}
              label={at('Получатель (как на карте)', 'Qabul qiluvchi (kartadagidek)')}
              placeholder="ISM FAMILIYA"
              value={card.holder}
              maxLength={60}
              onChange={(event) => update(index, { holder: event.target.value })}
            />
            <Input
              id={`card-bank-${card.key}`}
              label={at('Банк (необязательно)', 'Bank (ixtiyoriy)')}
              placeholder="Kapitalbank"
              value={card.bank}
              maxLength={60}
              onChange={(event) => update(index, { bank: event.target.value })}
            />
          </div>
        </section>
      ))}

      {cards.length < MAX_CARDS && (
        <button
          type="button"
          onClick={() => setCards([...cards, emptyDraft()])}
          className="flex h-14 w-full items-center justify-center gap-2 rounded-[20px] border-2 border-dashed border-line text-[15px] font-semibold text-ink-2 transition-colors hover:bg-surface"
        >
          <Plus size={18} />
          {at(`Добавить карту (${cards.length} из ${MAX_CARDS})`, `Karta qo'shish (${cards.length} / ${MAX_CARDS})`)}
        </button>
      )}

      <Button size="lg" fullWidth loading={saving} onClick={save}>
        {at('Сохранить', 'Saqlash')}
      </Button>
    </div>
  );
}
