'use client';

/**
 * Nonvoyning to'lov kartasi — plastik karta ko'rinishida (NON MUQADDAS).
 *  - PlasticCard  — bitta karta: tandir rangidagi gradient, chip, katta raqam, egasi, Uzcard / Humo / Visa belgisi
 *  - CardCarousel — 1–3 karta: surib almashtiriladi (scroll-snap), keyingi karta chetidan ko'rinib turadi, nuqtalar
 * O'lchamlar konteyner kengligiga bog'liq (cqw) — karta har qanday ekranda bir xil proporsiyada.
 */
import { useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { CardType, PaymentCard } from '@/types';

/** Har bir karta o'z rangida — bir-biridan oson ajraladi (oq matn bilan kontrast ≥ 4.5:1) */
const PALETTES = [
  'linear-gradient(135deg, #2a1206 0%, #6e3010 46%, #a9561f 100%)', // tandir qobig'i
  'linear-gradient(135deg, #0f0d0c 0%, #2a201a 52%, #57391f 100%)', // espresso
  'linear-gradient(135deg, #2f1a07 0%, #74480d 50%, #a8741c 100%)', // oltin bug'doy
];

/** To'lov tizimi belgisi — oddiy matnli belgi (rasmiy logotip emas) */
function NetworkMark({ type }: { type: CardType }) {
  if (type === 'visa') {
    return <span className="text-[7.4cqw] leading-none font-black tracking-[-0.04em] italic">VISA</span>;
  }
  if (type === 'humo') {
    return (
      <span className="flex items-center gap-[1.2cqw] text-[4.6cqw] leading-none font-extrabold tracking-[0.06em]">
        <span aria-hidden className="size-[3.6cqw] rounded-full border-[0.7cqw] border-current" />
        HUMO
      </span>
    );
  }
  return <span className="text-[4.4cqw] leading-none font-extrabold tracking-[0.08em]">UZCARD</span>;
}

/** EMV chip */
function Chip() {
  return (
    <svg viewBox="0 0 46 34" aria-hidden className="h-auto w-[12cqw]">
      <defs>
        <linearGradient id="chip-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f6dc9a" />
          <stop offset="0.5" stopColor="#d6a84e" />
          <stop offset="1" stopColor="#f2d58c" />
        </linearGradient>
      </defs>
      <rect x="0.5" y="0.5" width="45" height="33" rx="6" fill="url(#chip-gold)" stroke="#9c7428" strokeOpacity="0.5" />
      <path
        d="M0 12h13m20 0h13M0 22h13m20 0h13M16 0v9m14-9v9m-14 16v9m14-9v9M13 9h20v16H13z"
        fill="none"
        stroke="#8a6420"
        strokeOpacity="0.55"
        strokeWidth="1.2"
      />
    </svg>
  );
}

const TYPE_LABELS: Record<CardType, string> = { uzcard: 'Uzcard', humo: 'Humo', visa: 'Visa' };

export function PlasticCard({
  card,
  index = 0,
  copied = false,
  copiedLabel = '',
  onClick,
  className,
}: {
  card: PaymentCard;
  index?: number;
  /** "Nusxalandi" belgisi */
  copied?: boolean;
  copiedLabel?: string;
  onClick?: () => void;
  className?: string;
}) {
  // Bo'shliqlarsiz 4 tadan guruh (admin ko'rinishida kiritilmagan raqamlar — "•")
  const groups = card.number.replace(/\s/g, '').match(/.{1,4}/g) ?? [];
  const Tag = onClick ? 'button' : 'div';

  return (
    <div className={cn('@container w-full', className)}>
      <Tag
        type={onClick ? 'button' : undefined}
        onClick={onClick}
        aria-label={onClick ? `${TYPE_LABELS[card.type]} ${card.number}` : undefined}
        className={cn(
          'relative block aspect-[1.586] w-full overflow-hidden rounded-[5.5cqw] text-left text-white select-none',
          'shadow-[0_18px_36px_-18px_rgb(42_18_6/0.65),0_2px_6px_-2px_rgb(42_18_6/0.3)]',
          onClick && 'transition-transform duration-200 ease-out-expo active:scale-[0.98]',
        )}
        style={{ background: PALETTES[index % PALETTES.length] }}
      >
        {/* Yorug'lik va nozik naqsh (guilloche) */}
        <span
          aria-hidden
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(120% 90% at 100% 0%, rgb(255 255 255 / 0.22) 0%, transparent 55%), repeating-radial-gradient(circle at 92% 118%, rgb(255 255 255 / 0.07) 0 1px, transparent 1px 10px)',
          }}
        />
        <span aria-hidden className="absolute inset-0 rounded-[inherit] ring-1 ring-white/15 ring-inset" />

        <span className="relative flex h-full flex-col justify-between p-[6.5cqw]">
          {/* Yuqori qator: brend va to'lov tizimi */}
          <span className="flex items-start justify-between gap-[3cqw]">
            <span className="min-w-0">
              <span className="block text-[7.6cqw] leading-[0.9] font-extrabold tracking-[-0.02em] [text-shadow:0_1px_2px_rgb(0_0_0/0.25)]">
                NON MUQADDAS
              </span>
              <span className="mt-[1.4cqw] block text-[3cqw] font-medium tracking-[0.18em] text-white/70 uppercase">
                Tandir noni
              </span>
            </span>
            <span className="shrink-0 pt-[0.6cqw] text-white/95">
              <NetworkMark type={card.type} />
            </span>
          </span>

          {/* Chip */}
          <Chip />

          {/* Raqam va egasi */}
          <span>
            <span className="price flex justify-between text-[7cqw] leading-none font-semibold tracking-[0.02em] whitespace-nowrap [text-shadow:0_1px_2px_rgb(0_0_0/0.35)]">
              {groups.map((group, i) => (
                <span key={i}>{group}</span>
              ))}
            </span>
            <span className="mt-[4cqw] flex items-end justify-between gap-[3cqw]">
              <span className="min-w-0 truncate text-[3.8cqw] font-semibold tracking-[0.08em] uppercase">
                {card.holder || 'Non Muqaddas'}
              </span>
              {card.bank && (
                <span className="max-w-[45%] shrink-0 truncate text-[3cqw] font-medium tracking-[0.12em] text-white/70 uppercase">
                  {card.bank}
                </span>
              )}
            </span>
          </span>
        </span>

        {/* "Nusxalandi" belgisi */}
        <span
          aria-hidden
          className={cn(
            // Chip qatorining o'ng tomonida — yozuv va raqamlarni yopmaydi
            'absolute top-[35%] right-[6.5cqw] flex items-center gap-[1.4cqw] rounded-full bg-white px-[3.4cqw] py-[1.8cqw] text-[3.6cqw] font-semibold text-ink shadow-thumb transition-all duration-200',
            copied ? 'scale-100 opacity-100' : 'pointer-events-none scale-90 opacity-0',
          )}
        >
          <Check className="size-[4cqw]" strokeWidth={3} />
          {copiedLabel}
        </span>
      </Tag>
    </div>
  );
}

/**
 * Kartalar karuseli. Bitta karta — to'liq kenglikda; 2–3 ta — 86% kenglik, keyingisi chetidan ko'rinadi.
 * onActiveChange — hozir markazdagi karta (pastdagi "Nusxa olish" tugmasi shu kartaga ishlaydi).
 */
export function CardCarousel({
  cards,
  active,
  onActiveChange,
  onCardClick,
  copiedIndex,
  copiedLabel,
  className,
}: {
  cards: PaymentCard[];
  active: number;
  onActiveChange: (index: number) => void;
  onCardClick?: (index: number) => void;
  copiedIndex?: number | null;
  copiedLabel?: string;
  className?: string;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const many = cards.length > 1;

  // Surilganda markazdagi kartani aniqlash
  const onScroll = () => {
    const element = scroller.current;
    if (!element) return;
    const center = element.scrollLeft + element.clientWidth / 2;
    let best = 0;
    let bestDistance = Infinity;
    Array.from(element.children).forEach((child, index) => {
      const node = child as HTMLElement;
      const distance = Math.abs(node.offsetLeft + node.offsetWidth / 2 - center);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = index;
      }
    });
    if (best !== active) onActiveChange(best);
  };

  const scrollTo = (index: number) => {
    const element = scroller.current;
    const node = element?.children[index] as HTMLElement | undefined;
    if (!element || !node) return;
    element.scrollTo({ left: node.offsetLeft - (element.clientWidth - node.offsetWidth) / 2, behavior: 'smooth' });
  };

  // Kartalar soni o'zgarsa (admin preview) — faol karta chegaradan chiqmasin
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (mounted && active > cards.length - 1) onActiveChange(Math.max(0, cards.length - 1));
  }, [cards.length, active, mounted, onActiveChange]);

  return (
    <div className={className}>
      <div
        ref={scroller}
        onScroll={many ? onScroll : undefined}
        className={cn(
          'no-scrollbar flex gap-3 overflow-x-auto px-5 py-3',
          many && 'snap-x snap-mandatory scroll-px-5',
        )}
      >
        {cards.map((card, index) => (
          <div key={`${card.number}-${index}`} className={cn('shrink-0 snap-center', many ? 'basis-[86%]' : 'basis-full')}>
            <PlasticCard
              card={card}
              index={index}
              copied={copiedIndex === index}
              copiedLabel={copiedLabel}
              onClick={onCardClick ? () => (index === active ? onCardClick(index) : scrollTo(index)) : undefined}
            />
          </div>
        ))}
      </div>

      {many && (
        <div className="mt-1 flex justify-center gap-1.5" role="tablist">
          {cards.map((card, index) => (
            <button
              key={`${card.number}-dot`}
              type="button"
              role="tab"
              aria-selected={index === active}
              aria-label={`${index + 1} / ${cards.length}`}
              onClick={() => scrollTo(index)}
              className="flex h-6 items-center px-0.5"
            >
              <span
                className={cn(
                  'block h-1.5 rounded-full transition-all duration-300 ease-out-expo',
                  index === active ? 'w-5 bg-brand' : 'w-1.5 bg-track',
                )}
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
