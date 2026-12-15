import { useEffect, useState } from 'react';
import { useActions, useSettings } from '@/store';
import { analytics } from '@/shared/analytics';
import { CURRENCIES, CURRENCY_SYMBOL, type Currency } from '@/shared/config/currency';
import { today } from '@/shared/lib/date';
import { ensureRatesFor, useRatesVersion } from '@/shared/lib/rates';
import { useI18n } from '@/shared/i18n';
import { groupAmountInput, parseAmount } from '@/shared/lib/money';
import { Button, Segmented, Sheet, TextInput, useToast } from '@/shared/ui';
import styles from './Budget.module.css';
import { budgetIn, stampBudget } from './model';

interface Props {
  open: boolean;
  onClose: () => void;
  /** Валюта нового бюджета по умолчанию (на главной — валюта отчёта). В ней же подсказка «≈ …». */
  defaultCurrency?: Currency;
}

const toInput = (value: number) => groupAmountInput(String(value).replace('.', ','));

/** Шторка «Бюджет на месяц»: сумма и валюта лимита. */
export function BudgetSheet({ open, onClose, defaultCurrency }: Props) {
  const { t, fmt } = useI18n();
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
  const now = today();
  useRatesVersion(); // перерисовать подсказку, когда придут курсы
  useEffect(() => {
    if (open) void ensureRatesFor(now);
  }, [open, now]);

  // Подсказка «≈ …» в валюте отображения: по курсу записи бюджета, а для новой суммы — по сегодняшнему
  const viewCurrency = defaultCurrency ?? baseCurrency;
  const draft = value ? stampBudget(value, currency, monthlyBudget, now) : null;
  const approx =
    draft && draft.currency !== viewCurrency ? `${fmt.number(Math.round(budgetIn(draft, viewCurrency, now)), 0)} ${CURRENCY_SYMBOL[viewCurrency]}` : null;

  const save = () => {
    if (!value) return;
    updateSettings({ monthlyBudget: stampBudget(value, currency, monthlyBudget, now) });
    analytics.track(monthlyBudget ? 'budget_changed' : 'budget_set', { currency });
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
            options={CURRENCIES.map((c) => ({ value: c, label: c }))}
            onChange={setCurrency}
            ariaLabel={t('budget.currencyLabel')}
          />
        </div>
        <p className={styles.note}>{t('budget.note')}</p>
      </div>
    </Sheet>
  );
}
