/**
 * Android TV D-Pad & Media Remote Navigation.
 * Maps ArrowUp/Down/Left/Right to spatial focus movement between visible
 * interactive elements, handles Back/Escape navigation, and keeps inputs
 * usable with on-screen TV keyboards.
 */

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

function getFocusableElements(): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => {
      if (el.offsetParent === null && getComputedStyle(el).position !== 'fixed') return false;
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    }
  );
}

function findNextElement(
  current: HTMLElement,
  direction: 'up' | 'down' | 'left' | 'right'
): HTMLElement | null {
  const cur = current.getBoundingClientRect();
  const cx = cur.left + cur.width / 2;
  const cy = cur.top + cur.height / 2;

  let best: HTMLElement | null = null;
  let bestScore = Number.POSITIVE_INFINITY;

  for (const el of getFocusableElements()) {
    if (el === current) continue;
    const r = el.getBoundingClientRect();
    const ex = r.left + r.width / 2;
    const ey = r.top + r.height / 2;
    const dx = ex - cx;
    const dy = ey - cy;

    if (direction === 'right' && dx <= 8) continue;
    if (direction === 'left' && dx >= -8) continue;
    if (direction === 'down' && dy <= 8) continue;
    if (direction === 'up' && dy >= -8) continue;

    const primary = direction === 'left' || direction === 'right' ? Math.abs(dx) : Math.abs(dy);
    const secondary = direction === 'left' || direction === 'right' ? Math.abs(dy) : Math.abs(dx);
    const score = primary + secondary * 2.5;
    if (score < bestScore) {
      bestScore = score;
      best = el;
    }
  }

  return best;
}

export function initTvRemoteNavigation(): () => void {
  const onKeyDown = (event: KeyboardEvent) => {
    const active = document.activeElement as HTMLElement | null;
    const isInput =
      active &&
      (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.tagName === 'SELECT');

    if (event.key === 'ArrowUp' || event.key === 'ArrowDown' || event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      // Allow cursor movement inside text inputs unless pressing up/down to exit
      if (isInput && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) return;

      const dir =
        event.key === 'ArrowUp'
          ? 'up'
          : event.key === 'ArrowDown'
            ? 'down'
            : event.key === 'ArrowLeft'
              ? 'left'
              : 'right';

      const current = active && active !== document.body ? active : getFocusableElements()[0];
      if (!current) return;
      const next = findNextElement(current, dir);
      if (next) {
        event.preventDefault();
        next.focus({ preventScroll: false });
        next.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
      }
      return;
    }

    if (event.key === 'GoBack' || event.key === 'BrowserBack') {
      if (window.history.length > 1) {
        event.preventDefault();
        window.history.back();
      }
    }
  };

  window.addEventListener('keydown', onKeyDown);
  return () => window.removeEventListener('keydown', onKeyDown);
}
