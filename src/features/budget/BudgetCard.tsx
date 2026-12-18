import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import type { Expense } from '@/entities/expense';
import type { Currency } from '@/shared/config/currency';
import type { Period } from '@/features/period';
import { useSettings } from '@/store';
import { useI18n } from '@/shared/i18n';
import { cn } from '@/shared/lib/cn';
import { today } from '@/shared/lib/date';
import { ensureRatesFor, useRatesVersion } from '@/shared/lib/rates';
import { Icon, IconButton } from '@/shared/ui';
import styles from './Budget.module.css';
import { BudgetSheet } from './BudgetSheet';
import { dismissBudgetInvite, useBudgetInviteHidden } from './inviteState';
import { budgetIn, budgetProgress, budgetRateDay, roundMoney } from './model';

interface Props {
  period: Period;
  /** Траты выбранного месяца. Категории, скрытые «глазком», в бюджете тоже считаются. */
  expenses: Expense[];
  /** Валюта отчёта на главной — в ней показывается и считается вся карточка. */
  displayCurrency: Currency;
}

/**
 * Карточка на главной: сколько осталось от бюджета месяца и сколько можно тратить в день.
 * Без бюджета — та же карточка с тратами открытого месяца (и в прошлых месяцах) и «Укажите бюджет на месяц»; крестик прячет её до 1-го числа.
 */
export function BudgetCard({ period, expenses, displayCurrency }: Props) {
  const { t, fmt } = useI18n();
  const { monthlyBudget } = useSettings();
  const [open, setOpen] = useState(false);
  const currency = displayCurrency;
  const now = today();
  const ratesVersion = useRatesVersion();
  const inviteHidden = useBudgetInviteHidden(now);

  // Бюджет считается по курсу на 1-е число показанного месяца — подгрузить этот курс, если его ещё нет
  const rateDay = monthlyBudget && monthlyBudget.currency !== currency ? budgetRateDay(period.start) : null;
  useEffect(() => {
    if (rateDay) void ensureRatesFor(rateDay);
  }, [rateDay]);

  const progress = useMemo(
    () => budgetProgress(expenses, currency, period.start, period.end, now),
    [expenses, currency, period.start, period.end, now],
  );
  const total = useMemo(
    () => (monthlyBudget ? budgetIn(monthlyBudget, currency, period.start) : 0),
    // ratesVersion — пересчитать, когда загрузится курс на 1-е число месяца
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [monthlyBudget, currency, period.start, ratesVersion],
  );

  if (period.kind !== 'month' || progress.phase === 'future') return null;
  // В карточке суммы округлены до целых — «≈ 11 € в день», а не «10,70 €»
  const money = (v: number) => roundMoney(fmt, v, currency);

  /* ---------- Бюджет не задан: та же карточка, но вместо остатка — траты открытого месяца (текущий и прошлые) ---------- */
  if (!monthlyBudget) {
    if (inviteHidden) return null;
    return (
      <>
        <section className={cn(styles.card, styles.ok)} aria-label={t('budget.title')}>
          <header className={styles.head}>
            <span className={styles.title}>{t('budget.title')}</span>
            <IconButton
              icon="close"
              variant="close"
              label={t('budget.hideInvite')}
              className={styles.dismiss}
              onClick={dismissBudgetInvite}
            />
          </header>
          <button type="button" className={styles.setButton} onClick={() => setOpen(true)}>
            <span className={styles.left}>{money(progress.spent)}</span>
            <span className={styles.row}>{t('budget.spentMonth')}</span>
            <span className={styles.setPrompt}>
              {t('budget.setPrompt')}
              <Icon name="chevronRight" size={16} />
            </span>
          </button>
        </section>
        <BudgetSheet open={open} onClose={() => setOpen(false)} defaultCurrency={displayCurrency} />
      </>
    );
  }

  const left = total - progress.spent;
  const over = left < 0;
  const share = total > 0 ? Math.min(progress.spent / total, 1) : 1;
  const forecastOver = progress.phase === 'current' && progress.forecast > total && !over;
  // Пора притормозить: прогноз выше бюджета или потрачено больше 90%
  const tone = over ? 'over' : forecastOver || share > 0.9 ? 'warn' : 'ok';

  return (
    <>
      <section className={cn(styles.card, styles[tone])} aria-label={t('budget.title')}>
        <header className={styles.head}>
          <span className={styles.title}>{t('budget.title')}</span>
          <button type="button" className={styles.edit} onClick={() => setOpen(true)}>
            {t('budget.edit')}
          </button>
        </header>
        <p className={styles.left}>{over ? t('budget.over', { amount: money(-left) }) : t('budget.left', { amount: money(left) })}</p>
        <div
          className={styles.bar}
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={Math.round(total)}
          aria-valuenow={Math.round(progress.spent)}
          style={{ '--share': `${share * 100}%` } as CSSProperties}
        />
        <div className={styles.row}>
          <span>{t('budget.spentOf', { spent: money(progress.spent), total: money(total) })}</span>
          {progress.phase === 'current' && !over && progress.daysLeft > 0 && (
            <span className={styles.perDay}>{t('budget.perDay', { amount: money(left / progress.daysLeft) })}</span>
          )}
        </div>
        {progress.phase === 'current' && progress.avgDaily > 0 && (
          <p className={styles.forecast}>
            <Icon name={forecastOver || over ? 'trendUp' : 'trendDown'} size={16} />
            {forecastOver
              ? t('budget.forecastOver', { amount: money(progress.forecast) })
              : t('budget.forecast', { amount: money(progress.forecast) })}
          </p>
        )}
      </section>
      <BudgetSheet open={open} onClose={() => setOpen(false)} defaultCurrency={displayCurrency} />
    </>
  );
}
