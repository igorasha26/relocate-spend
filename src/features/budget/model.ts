import { sumIn, type Expense } from '@/entities/expense';
import { CURRENCY_SYMBOL, type Currency } from '@/shared/config/currency';
import type { Formatters } from '@/shared/i18n/format';
import { daysBetweenInclusive, startOfMonth, type ISODate } from '@/shared/lib/date';
import { convertWith, getRatesFor } from '@/shared/lib/rates';
import type { MonthlyBudget } from '@/store';

/** День, по курсу которого считается бюджет месяца: всегда 1-е число этого месяца (решение owner 16.12). */
export function budgetRateDay(month: ISODate): ISODate {
  return startOfMonth(month);
}

/** Сумма бюджета в валюте `currency` для месяца, в который входит `month`. Та же валюта — без курса. */
export function budgetIn(budget: MonthlyBudget, currency: Currency, month: ISODate): number {
  if (budget.currency === currency) return budget.amount;
  return convertWith(budget.amount, budget.currency, currency, getRatesFor(budgetRateDay(month)).rates);
}

/** Сумма, округлённая до целых: «≈ 427 €», «58 550 RSD». */
export function roundMoney(fmt: Formatters, value: number, currency: Currency): string {
  return `${fmt.number(Math.round(value), 0)} ${CURRENCY_SYMBOL[currency]}`;
}

/** Сумма или валюта отличаются от сохранённого бюджета. */
export function budgetChanged(amount: number, currency: Currency, previous: MonthlyBudget | null | undefined): boolean {
  return !previous || previous.amount !== amount || previous.currency !== currency;
}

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
