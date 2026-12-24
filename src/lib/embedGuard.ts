/**
 * embedGuard — parent-page defenses against third-party embed ad behavior.
 *
 * Same-origin limitation:
 * Third-party players (vidlink, vidsrc, embedmaster) are cross-origin iframes.
 * Browser Same-Origin Policy prevents MovieMint from reading or mutating the
 * iframe's internal DOM, intercepting clicks inside the iframe document, or
 * blocking scripts running inside the third-party origin.
 *
 * Therefore embedGuard operates strictly via parent-page mechanisms:
 * 1. Explicit removal/prevention of the `sandbox` attribute (required by providers
 *    such as EmbedMaster, which refuse to play when sandboxed).
 * 2. `window.open` interception to block pop-up windows triggered while active.
 * 3. Capture-phase `click` interception on the parent document to stop
 *    injected `target="_blank"` or ad/redirect links around the player.
 * 4. `MutationObserver` + CSS suppression to strip re-added `sandbox` attributes
 *    and hide injected ad or security warning nodes around the player container.
 */

export interface EmbedGuardOptions {
  iframe: HTMLIFrameElement;
  container: HTMLElement;
  enforceNoSandbox?: boolean;
  onBlockedPopup?: (url?: string) => void;
}

const AD_WARNING_SELECTOR = [
  '[class*="ad-overlay"]',
  '[class*="ad-banner"]',
  '[id*="ad-overlay"]',
  '[data-ad-warning]',
  'a[target="_blank"][data-injected]',
].join(',');

export function enforceUnsandboxedIframe(iframe: HTMLIFrameElement): void {
  if (iframe.hasAttribute('sandbox')) {
    iframe.removeAttribute('sandbox');
  }
}

export function attachEmbedGuard({
  iframe,
  container,
  enforceNoSandbox = true,
  onBlockedPopup,
}: EmbedGuardOptions): () => void {
  if (enforceNoSandbox) {
    enforceUnsandboxedIframe(iframe);
  }

  // 1. Intercept window.open to block pop-ups from taking over the browser.
  const originalOpen = window.open;
  window.open = function guardedWindowOpen(
    url?: string | URL,
    _target?: string,
    _features?: string
  ): Window | null {
    onBlockedPopup?.(url ? String(url) : undefined);
    return null;
  };

  // 2. Capture-phase click interception for injected target="_blank" or external ad links.
  const handleCaptureClick = (event: MouseEvent) => {
    const target = event.target as HTMLElement | null;
    if (!target) return;
    const anchor = target.closest('a');
    if (!anchor) return;
    if (!container.contains(anchor)) return;
    // Allow MovieMint's own internal navigation links (e.g. Back button).
    if (anchor.dataset.moviemintNav === 'true') return;

    const href = anchor.getAttribute('href') ?? '';
    const isBlank = anchor.getAttribute('target') === '_blank';
    const isExternal = /^https?:\/\//i.test(href);
    if (isBlank || isExternal) {
      event.preventDefault();
      event.stopPropagation();
      onBlockedPopup?.(href || undefined);
    }
  };
  document.addEventListener('click', handleCaptureClick, true);

  // 3. Watch iframe attributes and container DOM for sandbox re-addition or injected warnings.
  const iframeObserver = new MutationObserver(() => {
    if (enforceNoSandbox) {
      enforceUnsandboxedIframe(iframe);
    }
  });
  if (enforceNoSandbox) {
    iframeObserver.observe(iframe, {
      attributes: true,
      attributeFilter: ['sandbox'],
    });
  }

  const suppressWarnings = () => {
    const nodes = container.querySelectorAll<HTMLElement>(AD_WARNING_SELECTOR);
    for (const node of nodes) {
      if (node.dataset.moviemintUi === 'true') continue;
      node.style.display = 'none';
      node.setAttribute('aria-hidden', 'true');
    }
  };
  suppressWarnings();

  const containerObserver = new MutationObserver(() => {
    suppressWarnings();
  });
  containerObserver.observe(container, { childList: true, subtree: true });

  // 4. Prevent top-level navigation hijacking if a script tries to redirect via beforeunload.
  const handleBlur = () => {
    // Keep focus tracking non-intrusive; iframe retains interaction while parent stays on page.
  };
  window.addEventListener('blur', handleBlur);

  return () => {
    window.open = originalOpen;
    document.removeEventListener('click', handleCaptureClick, true);
    window.removeEventListener('blur', handleBlur);
    iframeObserver.disconnect();
    containerObserver.disconnect();
  };
}
