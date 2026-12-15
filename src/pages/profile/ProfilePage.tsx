import { useState, type CSSProperties } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppState, useScanQuota } from '@/store';
import { analytics } from '@/shared/analytics';
import { ENV, HAS_BACKEND } from '@/shared/config/env';
import { useFeature } from '@/shared/config/features';
import { APP_VERSION, FREE_SCAN_LIMIT, routes } from '@/shared/config/routes';
import { LANGUAGE_META, LANGUAGES, useI18n } from '@/shared/i18n';
import { today } from '@/shared/lib/date';
import { InstallSheet, isStandalone } from '@/features/install-prompt';
import { BudgetSheet, budgetIn } from '@/features/budget';
import { CURRENCY_SYMBOL } from '@/shared/config/currency';
import { useExportCsv } from '@/features/export-csv';
import { FeedbackSheet } from '@/features/feedback';
import { Onboarding } from '@/features/onboarding';
import { usePeriodLabels } from '@/features/period';
import { Icon, InfoCard, ListGroup, ListRow, Page, PageHeader, SectionLabel, Switch } from '@/shared/ui';
import { AccountSection } from './AccountSection';
import { GroupsSection } from './GroupsSection';
import { RatesNote } from './RatesNote';
import { PreferenceSheets, type PreferenceSheet } from './PreferenceSheets';
import styles from './ProfilePage.module.css';

/** 06 · Профиль и настройки. */
export function ProfilePage() {
  const { t, fmt } = useI18n();
  const navigate = useNavigate();
  const labels = usePeriodLabels();
  const { settings, categories } = useAppState();
  const quota = useScanQuota(FREE_SCAN_LIMIT);
  const [sheet, setSheet] = useState<PreferenceSheet>(null);
  const [installOpen, setInstallOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [budgetOpen, setBudgetOpen] = useState(false);
  const exportCsv = useExportCsv();
  const [statsOn, setStatsOn] = useState(() => !analytics.isOptedOut());
  const pro = useFeature('pro');
  // Уже открыто с главного экрана — пункт не нужен
  const [standalone] = useState(isStandalone);

  const now = today();
  const scans = quota.used;
  // Бюджет — в валюте, в которой его задали, и «≈» в основной валюте («50 000 RSD ≈ 427 €»)
  const budget = settings.monthlyBudget;
  const budgetLabel = !budget
    ? t('budget.notSet')
    : budget.currency === settings.baseCurrency
      ? fmt.money(budget.amount, budget.currency)
      : `${fmt.money(budget.amount, budget.currency)} ≈ ${fmt.number(Math.round(budgetIn(budget, settings.baseCurrency, now)), 0)} ${CURRENCY_SYMBOL[settings.baseCurrency]}`;
  const progress = Math.min(scans / FREE_SCAN_LIMIT, 1);

  const themeLabel = {
    light: t('profile.themeLight'),
    dark: t('profile.themeDark'),
    system: t('profile.themeSystem'),
  }[settings.theme];

  return (
    <Page>
      <PageHeader title={t('profile.title')} />

      <AccountSection>
        <GroupsSection />
      </AccountSection>

      {/* Тариф и лимит сканов — после бета-теста (флаг pro) */}
      {pro && (
        <section className={styles.plan}>
          <div className={styles.planText}>
            <p className={styles.planBadge}>{t('profile.free')}</p>
            <p className={styles.planTitle}>{t('profile.scans', { used: scans, limit: FREE_SCAN_LIMIT })}</p>
            <p className={styles.planHint}>{t('profile.scansHint', { month: labels.monthIn(now) })}</p>
            <div
              className={styles.progress}
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={FREE_SCAN_LIMIT}
              aria-valuenow={scans}
              style={{ '--progress': `${progress * 100}%` } as CSSProperties}
            />
          </div>
          <button type="button" className={styles.planButton} onClick={() => navigate(routes.pro)}>
            {t('profile.wantPro')}
          </button>
        </section>
      )}

      <section>
        <SectionLabel>{t('profile.preferences')}</SectionLabel>
        <ListGroup>
          <ListRow
            leading={<Icon name="banknote" />}
            title={t('profile.baseCurrency')}
            value={settings.baseCurrency}
            chevron
            onClick={() => setSheet('currency')}
          />
          <ListRow
            leading={<Icon name="globe" />}
            title={t('profile.language')}
            value={LANGUAGE_META[settings.language].nativeName}
            chevron
            onClick={() => setSheet('language')}
          />
          <ListRow leading={<Icon name="moon" />} title={t('profile.theme')} value={themeLabel} chevron onClick={() => setSheet('theme')} />
          <ListRow
            leading={<Icon name="grid" />}
            title={t('profile.categories')}
            value={categories.length}
            chevron
            onClick={() => navigate(routes.categories)}
          />
          <ListRow
            leading={<Icon name="chart" />}
            title={t('budget.title')}
            value={budgetLabel}
            chevron
            onClick={() => setBudgetOpen(true)}
          />
          <ListRow
            leading={<Icon name="download" />}
            title={t('export.row')}
            subtitle={t('export.hint')}
            chevron
            onClick={() => void exportCsv()}
          />
        </ListGroup>
        <RatesNote />
      </section>

      <ListGroup>
        {HAS_BACKEND && (
          <ListRow leading={<Icon name="message" />} title={t('feedback.row')} chevron onClick={() => setFeedbackOpen(true)} />
        )}
        <ListRow leading={<Icon name="book" />} title={t('onboarding.profileRow')} chevron onClick={() => setGuideOpen(true)} />
        {!standalone && (
          <ListRow
            leading={<Icon name="smartphone" />}
            title={t('install.profileRow')}
            chevron
            onClick={() => setInstallOpen(true)}
          />
        )}
        <ListRow leading={<Icon name="shield" />} title={t('privacy.row')} chevron onClick={() => navigate(routes.privacy)} />
      </ListGroup>

      {analytics.isConfigured() && (
        <Switch
          checked={statsOn}
          onChange={(on) => {
            setStatsOn(on);
            analytics.setOptOut(!on);
          }}
          label={t('profile.analytics')}
          hint={t('profile.analyticsHint')}
        />
      )}

      <InfoCard
        title={t('profile.languageCard')}
        text={LANGUAGES.map((code) => LANGUAGE_META[code].nativeName).join('  ·  ')}
      />

      <p className={styles.version}>
        {t('profile.version', { version: APP_VERSION })}
        {!ENV.isProduction && ` · ${t('profile.staging')}`}
      </p>

      <PreferenceSheets open={sheet} onClose={() => setSheet(null)} />
      <InstallSheet open={installOpen} onClose={() => setInstallOpen(false)} />
      <Onboarding open={guideOpen} onClose={() => setGuideOpen(false)} />
      <FeedbackSheet open={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
      <BudgetSheet open={budgetOpen} onClose={() => setBudgetOpen(false)} />
    </Page>
  );
}
