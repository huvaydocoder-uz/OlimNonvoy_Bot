import { Clock, Fish, Flame, Scissors, Snowflake, Truck, Wheat, type LucideIcon } from 'lucide-react';
import type { PromiseIcon } from '@/config/brand';

/** brand.ts dagi va'dalar ikonkalari */
export const PROMISE_ICONS: Record<PromiseIcon, LucideIcon> = {
  truck: Truck,
  fish: Fish,
  scissors: Scissors,
  snowflake: Snowflake,
  flame: Flame,
  wheat: Wheat,
  clock: Clock,
};
