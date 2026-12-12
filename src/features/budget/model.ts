import { sumIn, type Expense } from '@/entities/expense';
import type { Currency } from '@/shared/config/currency';
import { daysBetweenInclusive, type ISODate } from '@/shared/lib/date';

/**
 * Разовые траты, которые не растягиваются на месяц в прогнозе:
 * аренда за месяц вперёд или пошлина за ВНЖ не повторяются каждый день.
 */
export const ONE_OFF_CATEGORY_IDS: ReadonlySet<string> = new Set(['housing', 'docs', 'furniture']);

export type MonthPhase = 'past' | 'current' | 'future';

export interface BudgetProgress {
  phase: MonthPhase;
  spent: number;
  /** Средняя трата в день за прошедшие дни месяца (без разовых категорий). */
  avgDaily: number;
  /** Ожидаемая сумма к концу месяца, если тратить в том же темпе. */
  forecast: number;
  /** Дней до конца месяца, включая сегодня. */
  daysLeft: number;
}

export function monthPhase(start: ISODate, end: ISODate, now: ISODate): MonthPhase {
  if (now > end) return 'past';
  if (now < start) return 'future';
  return 'current';
}

/** Итог и прогноз месяца в валюте `currency`. `expenses` — уже только траты этого месяца. */
export function budgetProgress(
  expenses: readonly Expense[],
  currency: Currency,
  start: ISODate,
  end: ISODate,
  now: ISODate,
): BudgetProgress {
  const phase = monthPhase(start, end, now);
  const spent = sumIn(expenses, currency);
  if (phase !== 'current') {
    return { phase, spent, avgDaily: 0, forecast: spent, daysLeft: 0 };
  }
  const elapsed = daysBetweenInclusive(start, now);
  const daysLeft = daysBetweenInclusive(now, end);
  const regular = sumIn(
    expenses.filter((e) => !ONE_OFF_CATEGORY_IDS.has(e.categoryId)),
    currency,
  );
  const avgDaily = elapsed > 0 ? regular / elapsed : 0;
  // Сегодняшний день уже частично прожит — прогнозируем оставшиеся полные дни
  const forecast = spent + avgDaily * Math.max(daysLeft - 1, 0);
  return { phase, spent, avgDaily, forecast, daysLeft };
}
