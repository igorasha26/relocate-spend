import type { Expense } from '@/entities/expense';
import type { ParsedReceipt } from './model';

/**
 * Этот чек уже записан? Фискальный чек однозначно узнаётся по дате, времени (до минуты) и сумме:
 * два разных чека с совпадением всех трёх практически не встречаются.
 * Отдельный номер чека не храним, поэтому схема базы и синхронизация не меняются.
 */
export function findDuplicateReceipt(expenses: readonly Expense[], receipt: ParsedReceipt): Expense | undefined {
  return expenses.find(
    (e) =>
      e.source === 'qr' &&
      e.date === receipt.date &&
      e.time === receipt.time &&
      e.currency === receipt.currency &&
      Math.abs(e.amount - receipt.amount) < 0.01,
  );
}
