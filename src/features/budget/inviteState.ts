import { useSyncExternalStore } from 'react';
import { addMonths, isISODate, startOfMonth, today, type ISODate } from '@/shared/lib/date';

/**
 * Карточка «Укажите бюджет на месяц» закрыта крестиком — прячем её до 1-го числа
 * следующего месяца (решение owner 18.12). Хранится на устройстве: дата, с которой
 * карточка снова показывается.
 */
const KEY = 'relocate-spend:budget-invite-hidden-until';
const listeners = new Set<() => void>();

function read(): string {
  try {
    return localStorage.getItem(KEY) ?? '';
  } catch {
    return '';
  }
}

/** Скрыть карточку до 1-го числа следующего месяца. */
export function dismissBudgetInvite() {
  try {
    localStorage.setItem(KEY, addMonths(startOfMonth(today()), 1));
  } catch {
    /* не критично */
  }
  listeners.forEach((l) => l());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** true — карточка закрыта и срок ещё не вышел на дату `now`. */
export function useBudgetInviteHidden(now: ISODate): boolean {
  const until = useSyncExternalStore(subscribe, read, () => '');
  return isISODate(until) && now < until;
}
