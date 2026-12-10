import { useI18n, type TranslationKey } from '@/shared/i18n';
import { Button, Icon, Sheet, type IconName } from '@/shared/ui';
import styles from './PartnerOffer.module.css';

interface Props {
  open: boolean;
  onInvite: () => void;
  onAlone: () => void;
}

const BENEFITS: { icon: IconName; key: TranslationKey }[] = [
  { icon: 'users', key: 'partner.offerB1' },
  { icon: 'lock', key: 'partner.offerB2' },
  { icon: 'pie', key: 'partner.offerB3' },
];

/** «Ведёте бюджет вдвоём?» — после регистрации: пригласить партнёра или вести одному. */
export function PartnerOffer({ open, onInvite, onAlone }: Props) {
  const { t } = useI18n();
  return (
    <Sheet
      open={open}
      onClose={onAlone}
      title={t('partner.offerTitle')}
      closeLabel={t('common.close')}
      footer={
        <div className={styles.footer}>
          <Button icon="users" onClick={onInvite}>
            {t('partner.offerInvite')}
          </Button>
          <button type="button" className={styles.skip} onClick={onAlone}>
            {t('partner.offerAlone')}
          </button>
          <p className={styles.note}>{t('partner.offerNote')}</p>
        </div>
      }
    >
      <ul className={styles.list}>
        {BENEFITS.map((b) => (
          <li key={b.key} className={styles.item}>
            <span className={styles.icon}>
              <Icon name={b.icon} size={20} />
            </span>
            <span>{t(b.key)}</span>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
