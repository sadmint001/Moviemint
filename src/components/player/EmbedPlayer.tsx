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

const EMBED_LOAD_TIMEOUT_MS = 8000;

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

  useEffect(() => {
    const iframe = activeRef.current;
    const container = containerRef.current;
    if (!iframe || !container) return;

    loadedRef.current = false;
    const detachGuard = attachEmbedGuard({
      iframe,
      container,
    });

    const timeout = window.setTimeout(() => {
      if (!loadedRef.current) {
        onFailedRef.current?.(`Server ${sourceId} timed out. Switching automatically…`);
      }
    }, EMBED_LOAD_TIMEOUT_MS);

    const unsubscribeBridge = subscribeEmbedMasterEvents({
      onPlay: () => onPlayStateRef.current?.(true),
      onPause: () => onPlayStateRef.current?.(false),
      onEvent: (eventName) => {
        if (/error|unavailable|not.?found/i.test(eventName)) {
          onFailedRef.current?.(`Server ${sourceId} reported unavailable. Switching automatically…`);
        }
      },
    });

    // Listen for generic postMessage error signals from third-party embed players.
    const handleProviderMessage = (event: MessageEvent) => {
      const data = event.data as Record<string, unknown> | null | undefined;
      if (!data || typeof data !== 'object') return;
      const evt = typeof data.event === 'string' ? data.event : '';
      const nested =
        data.data && typeof data.data === 'object'
          ? (data.data as Record<string, unknown>)
          : null;
      const nestedEvt = nested && typeof nested.event === 'string' ? nested.event : '';
      if (
        evt === 'error' ||
        nestedEvt === 'error' ||
        data.status === 404 ||
        data.error === 'not_found'
      ) {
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
        allow="autoplay *; fullscreen *; picture-in-picture *; encrypted-media *"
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
