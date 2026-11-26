import type { MouseEvent, ReactNode } from 'react';
import { navigate } from '../../router';

/**
 * An in-app link: a real `<a href>` (works with the keyboard, middle-click and "open in new
 * tab"), but a plain click moves with the History router instead of reloading the page.
 * `to` must be an app path constant from `router.ts` (ADR-0001 Amendment 1: no open redirects).
 */
export function AppLink({
  to,
  className,
  children,
}: {
  to: string;
  className?: string;
  children: ReactNode;
}) {
  function onClick(event: MouseEvent<HTMLAnchorElement>) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
      return;
    event.preventDefault();
    navigate(to);
  }
  return (
    <a href={to} className={className} onClick={onClick}>
      {children}
    </a>
  );
}
