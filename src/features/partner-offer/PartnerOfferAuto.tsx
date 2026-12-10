import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { analytics } from '@/shared/analytics';
import { useSession } from '@/shared/api';
import { routes } from '@/shared/config/routes';
import { useGroups } from '@/store';
import { PartnerOffer } from './PartnerOffer';
import { dismissPartnerOffer, usePartnerOfferPending } from './state';

const DELAY_MS = 700;

/**
 * После регистрации — один раз: «Ведёте бюджет вдвоём?».
 * Не показывается, если человек уже в группе или его самого пригласили (на главной ждёт приглашение).
 * enabled — когда на экране нет других окон.
 */
export function PartnerOfferAuto({ enabled }: { enabled: boolean }) {
  const navigate = useNavigate();
  const session = useSession();
  const pending = usePartnerOfferPending();
  const { groups, invites, fresh } = useGroups();
  const [open, setOpen] = useState(false);

  // Уже есть группа или входящее приглашение — предлагать нечего
  useEffect(() => {
    if (pending && session && fresh && (groups.length > 0 || invites.length > 0)) dismissPartnerOffer();
  }, [pending, session, fresh, groups.length, invites.length]);

  const needed = pending && Boolean(session) && fresh && groups.length === 0 && invites.length === 0;

  useEffect(() => {
    if (!enabled || !needed) return;
    const timer = window.setTimeout(() => {
      setOpen(true);
      analytics.track('partner_offer_shown');
    }, DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [enabled, needed]);

  const finish = (choice: 'invite' | 'alone') => {
    analytics.track('partner_offer_choice', { choice });
    setOpen(false);
    dismissPartnerOffer();
    if (choice === 'invite') navigate(routes.partner);
  };

  return <PartnerOffer open={open} onInvite={() => finish('invite')} onAlone={() => finish('alone')} />;
}
