import { useMemo, useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { analytics } from '@/shared/analytics';
import { useSession } from '@/shared/api';
import { routes } from '@/shared/config/routes';
import { useI18n, type TranslationKey } from '@/shared/i18n';
import { Button, Icon, Page, PageHeader, Switch, TextInput, useToast } from '@/shared/ui';
import { groupErrorCode, groupsStore, groupSpace, useActions, useAppState, useSpace, useSync } from '@/store';
import styles from './GroupPages.module.css';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * «Общий бюджет» одним экраном: имя, почта партнёра, перенос трат → группа создана, приглашение ушло.
 * Затем — «Отправить ссылку партнёру»: в письме ссылки нет, поэтому ссылку отправляет сам человек.
 */
export function InvitePartnerPage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const toast = useToast();
  const session = useSession();
  const sync = useSync();
  const { expenses } = useAppState();
  const { moveExpenses } = useActions();
  const { setSpace } = useSpace();
  const personal = useMemo(() => expenses.filter((e) => !e.groupId), [expenses]);

  const initialName = groupsStore.me()?.name ?? '';
  const [myName, setMyName] = useState(initialName);
  const [email, setEmail] = useState('');
  const [move, setMove] = useState(true);
  const [error, setError] = useState<TranslationKey | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<{ groupId: string; email: string } | null>(null);

  if (!session) return <Navigate to={routes.signup} replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const mail = email.trim().toLowerCase();
    if (!EMAIL_RE.test(mail)) return setError('groups.errors.invalid_email');
    if (mail === session.user.email.toLowerCase()) return setError('partner.ownEmail');
    setBusy(true);
    setError(null);
    try {
      if (myName.trim() && myName.trim() !== initialName) await groupsStore.setDisplayName(myName.trim());
      const groupId = await groupsStore.createGroup(t('partner.defaultName'));
      analytics.track('group_created', { from: 'partner' });
      if (move && personal.length > 0) moveExpenses(personal.map((x) => x.id), groupId);
      await groupsStore.invite(groupId, mail);
      analytics.track('group_invite_sent', { from: 'partner' });
      void sync.refreshGroups();
      setSent({ groupId, email: mail });
    } catch (err) {
      setError(`groups.errors.${groupErrorCode(err)}` as TranslationKey);
    } finally {
      setBusy(false);
    }
  };

  const share = async () => {
    if (!sent) return;
    const url = window.location.origin;
    const text = t('partner.shareText', { email: sent.email, url });
    analytics.track('partner_link_shared');
    try {
      if (navigator.share) {
        await navigator.share({ text });
        return;
      }
      await navigator.clipboard.writeText(text);
      toast(t('partner.copied'));
    } catch {
      /* отменили шаринг — ничего не делаем */
    }
  };

  const finish = () => {
    if (sent) setSpace(groupSpace(sent.groupId));
    navigate(routes.home, { replace: true });
  };

  if (sent) {
    return (
      <Page>
        <PageHeader title={t('partner.title')} onBack={finish} />
        <div className={styles.sent}>
          <span className={styles.sentIcon}>
            <Icon name="mail" size={28} />
          </span>
          <h2>{t('partner.sentTitle')}</h2>
          <p className={styles.lead}>{t('partner.sentText', { email: sent.email })}</p>
        </div>
        <div className={styles.footer}>
          <Button icon="share" onClick={() => void share()}>
            {t('partner.share')}
          </Button>
          <Button variant="secondary" onClick={finish}>
            {t('partner.done')}
          </Button>
        </div>
      </Page>
    );
  }

  return (
    <Page>
      <PageHeader title={t('partner.title')} onBack={() => navigate(-1)} />
      <form className={styles.stack} onSubmit={(e) => void submit(e)} noValidate>
        <p className={styles.lead}>{t('partner.lead')}</p>
        <TextInput
          label={t('partner.myNameLabel')}
          placeholder={t('groups.namePlaceholder')}
          value={myName}
          maxLength={40}
          onChange={(e) => setMyName(e.target.value)}
          leadingIcon="user"
        />
        <TextInput
          label={t('partner.emailLabel')}
          type="email"
          inputMode="email"
          autoCapitalize="none"
          autoComplete="off"
          leadingIcon="mail"
          placeholder="name@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoFocus
        />
        {personal.length > 0 && (
          <Switch
            checked={move}
            onChange={setMove}
            label={t('partner.moveLabel')}
            hint={t('partner.moveHint', { count: personal.length })}
          />
        )}
        {error && (
          <p className={styles.error} role="alert">
            {t(error)}
          </p>
        )}
        <div className={styles.footer}>
          <Button type="submit" icon="users" disabled={busy || !email.trim()}>
            {t('partner.send')}
          </Button>
        </div>
      </form>
    </Page>
  );
}
