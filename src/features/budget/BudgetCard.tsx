import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import type { Expense } from '@/entities/expense';
import { CURRENCY_SYMBOL, type Currency } from '@/shared/config/currency';
import type { Period } from '@/features/period';
import { useSettings } from '@/store';
import { useI18n } from '@/shared/i18n';
import { cn } from '@/shared/lib/cn';
import { today } from '@/shared/lib/date';
import { ensureRatesFor, useRatesVersion } from '@/shared/lib/rates';
import { Icon } from '@/shared/ui';
import styles from './Budget.module.css';
import { BudgetSheet } from './BudgetSheet';
import { budgetIn, budgetProgress, budgetRateDay } from './model';

interface Props {
  period: Period;
  /** Траты выбранного месяца. Категории, скрытые «глазком», в бюджете тоже считаются. */
  expenses: Expense[];
  /** Валюта отчёта на главной — в ней показывается и считается вся карточка. */
  displayCurrency: Currency;
}

/** Карточка на главной: сколько осталось от бюджета месяца и сколько можно тратить в день. */
export function BudgetCard({ period, expenses, displayCurrency }: Props) {
  const { t, fmt } = useI18n();
  const { monthlyBudget } = useSettings();
  const [open, setOpen] = useState(false);
  const currency = displayCurrency;
  const now = today();
  const ratesVersion = useRatesVersion();

  // У бюджета без сохранённых курсов (задан до APP-1) — подгрузить курс на его день
  const legacyDay = monthlyBudget && !monthlyBudget.rates ? budgetRateDay(monthlyBudget, now) : null;
  useEffect(() => {
    if (legacyDay) void ensureRatesFor(legacyDay);
  }, [legacyDay]);

  const progress = useMemo(
    () => budgetProgress(expenses, currency, period.start, period.end, now),
    [expenses, currency, period.start, period.end, now],
  );
  const total = useMemo(
    () => (monthlyBudget ? budgetIn(monthlyBudget, currency, now) : 0),
    // ratesVersion — пересчитать, когда загрузится курс для старого бюджета
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [monthlyBudget, currency, now, ratesVersion],
  );

  if (period.kind !== 'month' || progress.phase === 'future') return null;
  // В карточке суммы округлены до целых — «≈ 11 € в день», а не «10,70 €»
  const money = (v: number) => `${fmt.number(Math.round(v), 0)} ${CURRENCY_SYMBOL[currency]}`;

  /* ---------- Бюджет не задан: приглашение (только для текущего месяца) ---------- */
  if (!monthlyBudget) {
    if (progress.phase !== 'current') return null;
    return (
      <>
        <button type="button" className={cn(styles.card, styles.invite)} onClick={() => setOpen(true)}>
          <span className={styles.inviteIcon} aria-hidden>
            <Icon name="chart" size={22} />
          </span>
          <span className={styles.inviteBody}>
            <span className={styles.inviteTitle}>{t('budget.title')}</span>
            <span className={styles.inviteText}>
              {progress.avgDaily > 0 ? t('budget.inviteAvg', { avg: money(progress.avgDaily) }) : t('budget.inviteEmpty')}
            </span>
          </span>
          <span className={styles.inviteAction}>{t('budget.set')}</span>
        </button>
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
