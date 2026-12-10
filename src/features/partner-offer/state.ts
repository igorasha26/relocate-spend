import { useSyncExternalStore } from 'react';

/**
 * «Ведёте бюджет вдвоём?» — предлагаем один раз, сразу после регистрации.
 * Флаг ставится при создании аккаунта и снимается, как только человек ответил.
 */
const KEY = 'relocate-spend:partner-offer';
const listeners = new Set<() => void>();

function read(): boolean {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

function write(value: boolean) {
  try {
    if (value) localStorage.setItem(KEY, '1');
    else localStorage.removeItem(KEY);
  } catch {
    /* не критично */
  }
  listeners.forEach((l) => l());
}

/** Вызывается после регистрации: на главной появится предложение пригласить партнёра. */
export const requestPartnerOffer = () => write(true);
export const dismissPartnerOffer = () => write(false);

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export function usePartnerOfferPending(): boolean {
  return useSyncExternalStore(subscribe, read, () => false);
}
