import { sumIn, type Expense } from '@/entities/expense';
import type { Currency } from '@/shared/config/currency';
import { daysBetweenInclusive, startOfMonth, type ISODate } from '@/shared/lib/date';
import { convertWith, getRatesFor, type RateTable } from '@/shared/lib/rates';
import type { MonthlyBudget } from '@/store';

/** День, по курсу которого считается бюджет: дата записи, а у старых бюджетов — 1-е число месяца `now`. */
export function budgetRateDay(budget: MonthlyBudget, now: ISODate): ISODate {
  return budget.setAt ?? startOfMonth(now);
}

/** Курсы для бюджета: сохранённые вместе с ним, иначе — на день `budgetRateDay`. */
export function budgetRates(budget: MonthlyBudget, now: ISODate): RateTable {
  return budget.rates ?? getRatesFor(budgetRateDay(budget, now)).rates;
}

/** Сумма бюджета в валюте `currency` по курсу на дату записи бюджета. */
export function budgetIn(budget: MonthlyBudget, currency: Currency, now: ISODate): number {
  if (budget.currency === currency) return budget.amount;
  return convertWith(budget.amount, budget.currency, currency, budgetRates(budget, now));
}

/** Новый или изменённый бюджет: запоминаем день и курсы. Без изменений суммы и валюты — оставляем прежние. */
export function stampBudget(
  amount: number,
  currency: Currency,
  previous: MonthlyBudget | null | undefined,
  now: ISODate,
): MonthlyBudget {
  if (previous && previous.amount === amount && previous.currency === currency && previous.setAt) return previous;
  return { amount, currency, setAt: now, rates: getRatesFor(now).rates };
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
