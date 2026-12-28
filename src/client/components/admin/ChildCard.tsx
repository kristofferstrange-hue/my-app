import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { AdminUser } from '../../../shared/admin';

/** A new account: made with the "New user" form, or by approving a kid's request. */
export interface ChildCardData {
  kind: 'created' | 'approved';
  user: Pick<AdminUser, 'id' | 'username' | 'role'>;
}

export interface ChildCardProps {
  /** The account to show, or null for no card. A new object replaces the card. */
  card: ChildCardData | null;
  onClose: () => void;
}

/**
 * "Give this to your child" card on `/admin` (ENH-0023): the nickname, Kid / Grown-up, and what to
 * tell the child about the PIN (a neutral text for a grown-up). It never gets the PIN itself, so it cannot show it.
 *
 * The status region is always on the page (a region added together with its text is often not
 * read out) and holds only the text, so screen readers announce the result once. The focus goes to
 * Close, outside the region: after "Approve" the pressed button is gone, and after "Create" the
 * card may be off screen.
 */
export function ChildCard({ card, onClose }: ChildCardProps) {
  const { t } = useTranslation('admin');
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (card) closeRef.current?.focus();
  }, [card]);

  return (
    <div className={card ? 'child-card child-card--open' : 'child-card'}>
      <div role="status">
        {card ? (
          <>
            <p className="child-card__name">{card.user.username}</p>
            <p className="child-card__role">{t(`roles.${card.user.role}`)}</p>
            <p className="child-card__text">
              {card.kind === 'approved'
                ? t('card.approved', { name: card.user.username })
                : t(card.user.role === 'admin' ? 'card.createdAdmin' : 'card.created')}
            </p>
          </>
        ) : null}
      </div>
      {card ? (
        <button
          ref={closeRef}
          type="button"
          className="button button--small button--outline child-card__close"
          onClick={onClose}
        >
          {t('card.close')}
        </button>
      ) : null}
    </div>
  );
}
