import type { Category } from '@/entities/category';
import type { Expense, ExpenseItem, ExpensePerson } from '@/entities/expense';
import type { Currency } from '@/shared/config/currency';
import type { Language } from '@/shared/i18n';
import type { ISODate } from '@/shared/lib/date';
import type { RateTable } from '@/shared/lib/rates';

export type ThemePreference = 'light' | 'dark' | 'system';

export interface Settings {
  baseCurrency: Currency;
  theme: ThemePreference;
  language: Language;
  /** Дата первого запуска — «С вами с …». */
  createdAt: ISODate;
  /** Категории, которые не учитываются в кольце и итогах (выключены «глазком» на главной). */
  hiddenCategories: string[];
  /** Бюджет на месяц: лимит трат и валюта, в которой он задан. Нет — не задан. */
  monthlyBudget?: MonthlyBudget | null;
}

export interface MonthlyBudget {
  amount: number;
  currency: Currency;
  /** Когда бюджет задан или изменён. Нет — бюджет, заданный до APP-1 (берётся курс на 1-е число месяца). */
  setAt?: ISODate;
  /** Курсы на `setAt`: по ним бюджет переводится в валюту отображения и не «плавает» от курса. */
  rates?: RateTable;
}

/**
 * Запись о сканировании QR-чека. Хранится отдельно от расходов:
 * удаление расхода не возвращает потраченный скан бесплатного лимита.
 */
export interface ScanRecord {
  /** Хеш содержимого QR — повторный скан того же чека не считается дважды. */
  id: string;
  date: ISODate;
}

/** То, что сохраняется на диск. При изменении формы — поднять SCHEMA_VERSION и дописать миграцию. */
export interface PersistedState {
  version: number;
  expenses: Expense[];
  categories: Category[];
  settings: Settings;
  scans: ScanRecord[];
}

export type LoadStatus = 'loading' | 'ready' | 'error';

export interface AppState extends PersistedState {
  status: LoadStatus;
}

export type Action =
  | { type: 'load/start' }
  | { type: 'load/success'; payload: PersistedState }
  | { type: 'load/failure' }
  | { type: 'expense/add'; payload: Expense }
  | { type: 'expense/update'; payload: { id: string; patch: Partial<Omit<Expense, 'id' | 'createdAt'>>; me?: ExpensePerson | null } }
  /** Перенос трат в группу (groupId) или обратно в личные (null). */
  | { type: 'expense/move'; payload: { ids: string[]; groupId: string | null; me: ExpensePerson | null } }
  /** Убрать с устройства траты групп, в которых я больше не состою. */
  | { type: 'expense/dropGroups'; payload: { keepGroupIds: string[] } }
  | { type: 'expense/remove'; payload: { id: string } }
  | { type: 'item/add'; payload: { expenseId: string; item: ExpenseItem } }
  | { type: 'item/update'; payload: { expenseId: string; item: ExpenseItem } }
  | { type: 'item/remove'; payload: { expenseId: string; itemId: string } }
  | { type: 'category/add'; payload: Category }
  | { type: 'category/update'; payload: { id: string; patch: Partial<Omit<Category, 'id' | 'builtIn'>> } }
  | { type: 'category/remove'; payload: { id: string } }
  | { type: 'settings/update'; payload: Partial<Settings> }
  | { type: 'category/toggleHidden'; payload: { id: string } }
  /** Уточнение курсов на дату траты (без изменения updatedAt — это не правка пользователя). */
  | { type: 'expense/setRates'; payload: { id: string; eurRate: number; rates: RateTable; ratesDate: ISODate }[] }
  | { type: 'scan/record'; payload: ScanRecord }
  /** Изменения, пришедшие из облака (другое устройство или первый вход). */
  | { type: 'sync/apply'; payload: SyncPatch }
  /** Выход из аккаунта: данные аккаунта убираются с устройства. */
  | { type: 'sync/reset'; payload: PersistedState };

interface EntityPatch<T> {
  upsert: T[];
  remove: string[];
}

export interface SyncPatch {
  expenses: EntityPatch<Expense>;
  categories: EntityPatch<Category>;
  scans: EntityPatch<ScanRecord>;
  settings?: Settings;
}
