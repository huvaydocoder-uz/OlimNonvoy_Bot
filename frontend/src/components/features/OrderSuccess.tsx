'use client';

/**
 * Buyurtma qabul qilinganda — to'liq ekran.
 *  - Naqd: "Rahmat!", buyurtma raqami va summa
 *  - Kartaga o'tkazma: summa, nonvoy kartalari (NON MUQADDAS plastik karta, 3 tagacha — surib almashtiriladi),
 *    raqamni nusxalash va "Chekni yuklash" — skrinshot shu yerning o'zida adminlarga yuboriladi.
 *    Zaxira yo'l: "Botda yuborish" (bot chatida rekvizitlar bilan xabar bor).
 * Profildagi buyurtmalar tarixidan ham ochiladi (to'lanmagan karta buyurtmasi uchun).
 */
import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, Check, Copy, CreditCard, ImageUp, Send } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { CardCarousel } from './PaymentCardView';
import { brand } from '@/config/brand';
import { useCatalog } from '@/hooks/useCatalog';
import { useI18n } from '@/hooks/useI18n';
import type { TranslationKey } from '@/lib/i18n';
import { useTelegram } from '@/hooks/useTelegram';
import { api, ApiError } from '@/lib/api';
import { resizeImage } from '@/lib/imageResize';
import { copyText } from '@/lib/utils';
import type { Order } from '@/types';

type UploadState = 'idle' | 'uploading' | 'sent' | 'error';

function CardPayment({ order, onClose, onUpdated }: { order: Order; onClose: () => void; onUpdated?: (order: Order) => void }) {
  const { t, price } = useI18n();
  const { webApp, haptic } = useTelegram();
  const { config } = useCatalog();
  const cards = config?.cards ?? [];
  const [active, setActive] = useState(0);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const [upload, setUpload] = useState<UploadState>(order.hasReceipt && order.paymentStatus === 'pending' ? 'sent' : 'idle');
  const [error, setError] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);
  const card = cards[Math.min(active, cards.length - 1)];
  const declined = order.paymentStatus === 'failed' && upload !== 'sent';

  const copy = async (index: number) => {
    const target = cards[index];
    if (!target) return;
    if (await copyText(target.number.replace(/\s/g, ''))) {
      haptic.notify('success');
      setCopiedIndex(index);
      setTimeout(() => setCopiedIndex((current) => (current === index ? null : current)), 1800);
    }
  };

  const pickFile = () => {
    haptic.impact('light');
    fileInput.current?.click();
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setUpload('uploading');
    setError('');
    try {
      const image = await resizeImage(file);
      const updated = await api.uploadReceipt(order.id, image);
      haptic.notify('success');
      setUpload('sent');
      onUpdated?.(updated);
    } catch (err) {
      haptic.notify('error');
      const code = err instanceof ApiError ? err.code : err instanceof Error ? err.message : 'generic';
      const text = t(`errors.${code}` as TranslationKey);
      setError(text === `errors.${code}` ? t('errors.generic') : text);
      setUpload('error');
    } finally {
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  // Zaxira: bot chatiga qaytish — u yerda karta rekvizitlari bilan xabar bor, skrinshotni shu yerga yuborish mumkin
  const sendInBot = () => {
    haptic.impact('medium');
    if (webApp?.initData) webApp.close();
    else window.open(`https://t.me/${brand.botUsername}`, '_blank');
  };

  return (
    <>
      <div className="flex-1 overflow-y-auto pt-8 pb-4">
        <div className="px-5 text-center">
          <span className="mx-auto flex size-16 animate-pop-in items-center justify-center rounded-full bg-brand text-on-brand">
            {upload === 'sent' ? <Check size={32} strokeWidth={2.5} /> : <CreditCard size={30} strokeWidth={2} />}
          </span>
          <h2 className="mt-4 text-[28px] leading-tight font-semibold tracking-[-0.02em]">
            {upload === 'sent' ? t('cardPay.sentTitle') : t('cardPay.title')}
          </h2>
          <p className="mx-auto mt-1.5 max-w-[34ch] text-[15px] text-ink-2">
            {upload === 'sent' ? t('cardPay.sentText') : cards.length > 1 ? t('cardPay.textMany') : t('cardPay.text')}
          </p>
        </div>

        {/* Summa va buyurtma raqami */}
        <div className="mx-5 mt-5 flex items-center justify-between gap-3 rounded-[20px] bg-surface px-4 py-3.5">
          <div>
            <p className="text-[13px] text-ink-2">{t('cardPay.amount')}</p>
            <p className="price text-[24px] leading-tight font-semibold">{price(order.total)}</p>
          </div>
          <div className="text-right">
            <p className="text-[13px] text-ink-2">{t('cart.orderNumber')}</p>
            <p className="price text-[17px] font-semibold">#{order.id}</p>
          </div>
        </div>

        {declined && (
          <p className="mx-5 mt-3 flex items-start gap-2 rounded-[14px] bg-sale/10 px-3.5 py-3 text-[14px] text-sale">
            <AlertCircle size={18} className="mt-px shrink-0" />
            {t('cardPay.declined')}
          </p>
        )}

        {cards.length > 0 && upload !== 'sent' && (
          <>
            <CardCarousel
              cards={cards}
              active={active}
              onActiveChange={setActive}
              onCardClick={copy}
              copiedIndex={copiedIndex}
              copiedLabel={t('cardPay.copiedShort')}
              className="mt-2"
            />

            {/* Faol karta: raqamni nusxalash */}
            {card && (
              <div className="mx-5 mt-2">
                <Button size="md" variant="secondary" fullWidth onClick={() => copy(active)}>
                  {copiedIndex === active ? <Check size={18} strokeWidth={2.5} /> : <Copy size={18} />}
                  {copiedIndex === active ? t('cardPay.copied') : t('cardPay.copyNumber')}
                </Button>
                <p className="mt-2 text-center text-[13px] text-ink-2">
                  {cards.length > 1 ? t('cardPay.swipeHint') : t('cardPay.tapHint')}
                </p>
              </div>
            )}

            <ol className="mx-5 mt-5 space-y-2.5 text-[15px]">
              {[t('cardPay.step1', { price: price(order.total) }), t('cardPay.step2'), t('cardPay.step3')].map((step, index) => (
                <li key={step} className="flex items-start gap-3">
                  <span className="price flex size-6 shrink-0 items-center justify-center rounded-full bg-ink text-[13px] font-semibold text-white">
                    {index + 1}
                  </span>
                  <span className="pt-0.5">{step}</span>
                </li>
              ))}
            </ol>
          </>
        )}

        {upload === 'error' && error && (
          <p role="alert" className="mx-5 mt-4 flex items-start gap-2 rounded-[14px] bg-sale/10 px-3.5 py-3 text-[14px] text-sale">
            <AlertCircle size={18} className="mt-px shrink-0" />
            {error}
          </p>
        )}
      </div>

      <input ref={fileInput} type="file" accept="image/*" className="hidden" onChange={(event) => onFile(event.target.files?.[0])} />

      <div className="space-y-2 px-4 pt-3 pb-safe">
        {upload === 'sent' ? (
          <>
            <Button size="lg" fullWidth onClick={onClose}>
              {t('cart.backHome')}
            </Button>
            <Button size="md" variant="ghost" fullWidth className="mb-2" onClick={pickFile}>
              <ImageUp size={18} />
              {t('cardPay.reupload')}
            </Button>
          </>
        ) : (
          <>
            <Button size="lg" fullWidth loading={upload === 'uploading'} onClick={pickFile}>
              <ImageUp size={19} />
              {upload === 'uploading' ? t('cardPay.uploading') : t('cardPay.uploadReceipt')}
            </Button>
            <div className="mb-2 grid grid-cols-2 gap-2">
              <Button size="md" variant="ghost" onClick={sendInBot}>
                <Send size={17} />
                {t('cardPay.sendInBot')}
              </Button>
              <Button size="md" variant="ghost" onClick={onClose}>
                {t('cardPay.later')}
              </Button>
            </div>
          </>
        )}
      </div>
    </>
  );
}

export function OrderSuccess({
  order,
  onClose,
  onUpdated,
}: {
  order: Order | null;
  onClose: () => void;
  /** Chek yuklangandan keyin yangilangan buyurtma (buyurtmalar tarixi uchun) */
  onUpdated?: (order: Order) => void;
}) {
  const { t, price } = useI18n();
  if (!order || typeof document === 'undefined') return null;

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={t('cart.successTitle')} className="fixed inset-0 z-[70] mx-auto flex max-w-lg animate-fade-in flex-col bg-ground pt-app">
      {order.paymentMethod === 'card' && order.paymentStatus !== 'paid' ? (
        <CardPayment order={order} onClose={onClose} onUpdated={onUpdated} />
      ) : (
        <>
          <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
            <span className="flex size-24 animate-pop-in items-center justify-center rounded-full bg-brand text-on-brand">
              <Check size={46} strokeWidth={2.5} />
            </span>
            <h2 className="mt-7 text-[40px] leading-none font-semibold tracking-[-0.03em]">{t('cart.thanks')}</h2>
            <p className="mt-3 text-[17px]">{t('cart.onTheWay')}</p>
            <p className="mt-1.5 max-w-[30ch] text-[15px] text-ink-2">
              {order.paymentStatus === 'paid' ? t('cart.paidText', { id: order.id }) : t('cart.successText', { id: order.id })}
            </p>

            <dl className="mt-8 w-full divide-y divide-line rounded-[20px] bg-surface text-[15px]">
              <div className="flex items-center justify-between px-4 py-3.5">
                <dt className="text-ink-2">{t('cart.orderNumber')}</dt>
                <dd className="price font-semibold">#{order.id}</dd>
              </div>
              <div className="flex items-center justify-between px-4 py-3.5">
                <dt className="text-ink-2">{t('cart.total')}</dt>
                <dd className="price text-[17px] font-semibold">{price(order.total)}</dd>
              </div>
            </dl>
          </div>
          <div className="px-4 pb-safe">
            <Button size="lg" fullWidth className="mb-3" onClick={onClose}>
              {t('cart.backHome')}
            </Button>
          </div>
        </>
      )}
    </div>,
    document.body,
  );
}
