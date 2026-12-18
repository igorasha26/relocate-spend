import { useCategoryName } from '@/entities/category';
import { useAppState, useGroups } from '@/store';
import { analytics } from '@/shared/analytics';
import { useI18n } from '@/shared/i18n';
import { today } from '@/shared/lib/date';
import { useToast } from '@/shared/ui';
import { expensesToCsv, saveCsv } from './csv';

/** Выгрузка всех трат (личных и групп) в CSV. */
export function useExportCsv() {
  const { t } = useI18n();
  const toast = useToast();
  const { expenses, categories, settings } = useAppState();
  const { groups } = useGroups();
  const categoryName = useCategoryName();

  return async () => {
    if (expenses.length === 0) {
      toast(t('export.empty'));
      return;
    }
    const names = new Map(categories.map((c) => [c.id, categoryName.full(c)]));
    const csv = expensesToCsv(expenses, {
      header: t('export.header', { currency: settings.baseCurrency }),
      currency: settings.baseCurrency,
      categoryName: (id) => names.get(id) ?? id,
      groupName: (id) => (id ? (groups.find((g) => g.id === id)?.name ?? '') : t('export.personal')),
    });
    await saveCsv(csv, `relocatespend-${today()}.csv`);
    analytics.track('expenses_exported', { count: expenses.length });
    toast(t('export.done'));
  };
}
