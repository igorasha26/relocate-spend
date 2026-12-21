import { useEffect, useState } from 'react';
import { useActions, useSettings } from '@/store';
import { analytics } from '@/shared/analytics';
import { currenciesFor, type Currency } from '@/shared/config/currency';
import { startOfMonth, today } from '@/shared/lib/date';
import { ensureRatesFor, useRatesVersion } from '@/shared/lib/rates';
import { useI18n } from '@/shared/i18n';
import { groupAmountInput, parseAmount } from '@/shared/lib/money';
import { Button, Segmented, Sheet, TextInput, useToast } from '@/shared/ui';
import styles from './Budget.module.css';
import { budgetChanged, budgetIn, roundMoney } from './model';

interface Props {
  open: boolean;
  onClose: () => void;
  /** Валюта нового бюджета по умолчанию (на главной — валюта отчёта). В ней же подсказка «≈ …». */
  defaultCurrency?: Currency;
}

const toInput = (value: number) => groupAmountInput(String(value).replace('.', ','));

/** Шторка «Бюджет на месяц»: сумма и валюта лимита. */
export function BudgetSheet({ open, onClose, defaultCurrency }: Props) {
  const { t, fmt, language } = useI18n();
  const toast = useToast();
  const { monthlyBudget, baseCurrency } = useSettings();
  const { updateSettings } = useActions();
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState<Currency>(baseCurrency);

  // Каждое открытие начинается с сохранённого значения (подстройка состояния во время рендера)
  const [wasOpen, setWasOpen] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setAmount(monthlyBudget ? toInput(monthlyBudget.amount) : '');
      setCurrency(monthlyBudget?.currency ?? defaultCurrency ?? baseCurrency);
    }
  }

  const value = parseAmount(amount);
  const month = startOfMonth(today());
  useRatesVersion(); // перерисовать подсказку, когда придут курсы
  useEffect(() => {
    if (open) void ensureRatesFor(month);
  }, [open, month]);

  // Подсказка «≈ …» в валюте отображения — по курсу на 1-е число текущего месяца, как в карточке
  const viewCurrency = defaultCurrency ?? baseCurrency;
  const approx =
    value && currency !== viewCurrency
      ? roundMoney(fmt, budgetIn({ amount: value, currency }, viewCurrency, month), viewCurrency)
      : null;

  const save = () => {
    if (!value) return;
    const changed = budgetChanged(value, currency, monthlyBudget);
    updateSettings({ monthlyBudget: { amount: value, currency } });
    if (changed) analytics.track(monthlyBudget ? 'budget_changed' : 'budget_set', { currency });
    toast(t('budget.saved'));
    onClose();
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t('budget.title')}
      subtitle={t('budget.sheetSubtitle')}
      closeLabel={t('common.close')}
      footer={
        <div className={styles.sheetActions}>
          <Button onClick={save} disabled={!value}>
            {t('budget.save')}
          </Button>
          {monthlyBudget && (
            <Button
              variant="danger-link"
              onClick={() => {
                updateSettings({ monthlyBudget: null });
                analytics.track('budget_removed');
                toast(t('budget.removed'));
                onClose();
              }}
            >
              {t('budget.remove')}
            </Button>
          )}
        </div>
      }
    >
      <div className={styles.sheetBody}>
        <TextInput
          label={t('budget.amountLabel')}
          inputMode="decimal"
          enterKeyHint="done"
          autoComplete="off"
          placeholder="0"
          value={amount}
          onChange={(e) => setAmount(groupAmountInput(e.target.value.replace(/[^\d,.]/g, '').replace('.', ',')))}
          onKeyDown={(e) => e.key === 'Enter' && save()}
        />
        {approx && <p className={styles.approx}>≈ {approx}</p>}
        <div>
          <p className={styles.label}>{t('budget.currencyLabel')}</p>
          <Segmented
            value={currency}
            options={currenciesFor(language).map((c) => ({ value: c, label: c }))}
            onChange={setCurrency}
            ariaLabel={t('budget.currencyLabel')}
          />
        </div>
        <p className={styles.note}>{t('budget.note')}</p>
      </div>
    </Sheet>
  );
}
