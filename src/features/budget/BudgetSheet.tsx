import { useState } from 'react';
import { useActions, useSettings } from '@/store';
import { analytics } from '@/shared/analytics';
import { CURRENCIES, type Currency } from '@/shared/config/currency';
import { useI18n } from '@/shared/i18n';
import { groupAmountInput, parseAmount } from '@/shared/lib/money';
import { Button, Segmented, Sheet, TextInput, useToast } from '@/shared/ui';
import styles from './Budget.module.css';

interface Props {
  open: boolean;
  onClose: () => void;
  /** Валюта нового бюджета по умолчанию (на главной — валюта отчёта). */
  defaultCurrency?: Currency;
}

const toInput = (value: number) => groupAmountInput(String(value).replace('.', ','));

/** Шторка «Бюджет на месяц»: сумма и валюта лимита. */
export function BudgetSheet({ open, onClose, defaultCurrency }: Props) {
  const { t } = useI18n();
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

  const save = () => {
    if (!value) return;
    updateSettings({ monthlyBudget: { amount: value, currency } });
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
