import { amountIn, sortByDateDesc, type Expense } from '@/entities/expense';
import type { Currency } from '@/shared/config/currency';

/** Значение ячейки CSV: кавычки, если внутри разделитель, кавычка или перенос строки. */
function cell(value: string | number | undefined | null): string {
  const text = value === undefined || value === null ? '' : String(value);
  return /[";\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/**
 * Текст, который ввёл человек (магазин, комментарий, названия категорий и групп).
 * Начало с = + - @, таба или CR Excel и Google Таблицы выполнят как формулу —
 * в общей группе её мог бы подложить другой участник. Апостроф делает значение просто текстом.
 */
export function textCell(value: string | undefined | null): string {
  const text = value ?? '';
  return cell(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text);
}

/** Число с запятой — так его без настроек понимают Excel и Google Таблицы в ru/sr. */
const num = (value: number) => (Math.round(value * 100) / 100).toString().replace('.', ',');

export interface CsvOptions {
  header: string;
  currency: Currency;
  categoryName: (id: string) => string;
  groupName: (id: string | undefined) => string;
}

/**
 * Траты в CSV с разделителем «;». Первым идёт BOM, чтобы Excel
 * открыл кириллицу и сербскую латиницу без «кракозябр».
 */
export function expensesToCsv(expenses: readonly Expense[], o: CsvOptions): string {
  const rows = sortByDateDesc(expenses).map((e) =>
    [
      cell(e.date),
      cell(e.time),
      cell(num(e.amount)),
      cell(e.currency),
      cell(num(amountIn(e, o.currency))),
      textCell(o.categoryName(e.categoryId)),
      textCell(e.merchant),
      textCell(e.comment),
      textCell(o.groupName(e.groupId)),
    ].join(';'),
  );
  return '﻿' + [o.header, ...rows].join('\r\n') + '\r\n';
}

/** Сохранить файл: через «Поделиться» на телефонах, где это поддерживается, иначе — скачиванием. */
export async function saveCsv(content: string, filename: string): Promise<void> {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8' });
  const file = typeof File === 'function' ? new File([blob], filename, { type: 'text/csv' }) : null;
  if (file && navigator.canShare?.({ files: [file] }) && matchMedia('(pointer: coarse)').matches) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (error) {
      // Пользователь закрыл меню «Поделиться» — это не ошибка
      if ((error as Error).name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
