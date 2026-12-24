import { useEffect, useRef } from 'react';
import { attachEmbedGuard } from '../../lib/embedGuard';
import { subscribeEmbedMasterEvents } from '../../lib/embedmasterBridge';

interface EmbedPlayerProps {
  sourceId: string;
  url: string;
  title: string;
  iframeRef?: React.RefObject<HTMLIFrameElement | null>;
  onLoaded?: () => void;
  onFailed?: (reason: string) => void;
  onPlayStateChange?: (playing: boolean) => void;
}

const EMBED_LOAD_TIMEOUT_MS = 15000;

export function EmbedPlayer({
  sourceId,
  url,
  title,
  iframeRef: externalRef,
  onLoaded,
  onFailed,
  onPlayStateChange,
}: EmbedPlayerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const localRef = useRef<HTMLIFrameElement>(null);
  const activeRef = externalRef ?? localRef;
  const loadedRef = useRef(false);

  const onLoadedRef = useRef(onLoaded);
  onLoadedRef.current = onLoaded;
  const onFailedRef = useRef(onFailed);
  onFailedRef.current = onFailed;
  const onPlayStateRef = useRef(onPlayStateChange);
  onPlayStateRef.current = onPlayStateChange;

  // EmbedMaster forbids sandbox; other ad-heavy embed hosts can be sandboxed
  // without allow-popups / allow-top-navigation / allow-downloads to stop
  // automatic redirects and drive-by Opera installer downloads.
  const isEmbedMaster =
    sourceId === 'embed-moviejoy' ||
    sourceId === 'embed-m4uhd' ||
    sourceId === 'embed-embedmaster' ||
    url.includes('embedmaster.link');

  useEffect(() => {
    const iframe = activeRef.current;
    const container = containerRef.current;
    if (!iframe || !container) return;

    loadedRef.current = false;
    const detachGuard = attachEmbedGuard({
      iframe,
      container,
      enforceNoSandbox: isEmbedMaster,
    });

    const timeout = window.setTimeout(() => {
      if (!loadedRef.current) {
        onFailedRef.current?.(`Server ${sourceId} timed out. Switching automatically…`);
      }
    }, EMBED_LOAD_TIMEOUT_MS);

    const unsubscribeBridge = subscribeEmbedMasterEvents({
      onPlay: () => onPlayStateRef.current?.(true),
      onPause: () => onPlayStateRef.current?.(false),
    });

    // Only treat explicit fatal messages from this iframe's window as a server failure.
    const handleProviderMessage = (event: MessageEvent) => {
      if (event.source !== iframe.contentWindow) return;
      const data = event.data as Record<string, unknown> | null | undefined;
      if (!data || typeof data !== 'object') return;
      if (data.source === 'embedmaster_player' && data.event === 'error') {
        onFailedRef.current?.(`Server ${sourceId} unavailable. Switching automatically…`);
      }
    };
    window.addEventListener('message', handleProviderMessage);

    return () => {
      window.clearTimeout(timeout);
      window.removeEventListener('message', handleProviderMessage);
      detachGuard();
      unsubscribeBridge();
    };
  }, [activeRef, sourceId, url]);

  return (
    <div ref={containerRef} className="absolute inset-0 h-full w-full">
      <iframe
        ref={activeRef}
        key={sourceId}
        src={url}
        title={title}
        className="absolute inset-0 h-full w-full border-0"
        frameBorder={0}
        referrerPolicy="no-referrer"
        sandbox={
          isEmbedMaster
            ? undefined
            : 'allow-scripts allow-same-origin allow-forms allow-presentation'
        }
        allowFullScreen
        onLoad={() => {
          loadedRef.current = true;
          onLoadedRef.current?.();
        }}
        onError={() => {
          onFailedRef.current?.(`Server ${sourceId} failed to load. Switching automatically…`);
        }}
      />
    </div>
  );
}
