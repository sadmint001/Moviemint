export type EmbedMasterCommand =
  | 'play'
  | 'pause'
  | 'seek'
  | 'mute'
  | 'unmute'
  | 'volume'
  | 'fullscreen';

export function sendEmbedMasterCommand(
  iframe: HTMLIFrameElement | null,
  command: EmbedMasterCommand,
  value?: number
): void {
  iframe?.contentWindow?.postMessage(
    {
      source: 'embedmaster_player_command',
      command,
      value,
    },
    '*'
  );
}

export interface EmbedMasterEventHandlers {
  onPlay?: () => void;
  onPause?: () => void;
  onEvent?: (event: string, info: unknown) => void;
}

export function subscribeEmbedMasterEvents(
  handlers: EmbedMasterEventHandlers
): () => void {
  const onMessage = (event: MessageEvent) => {
    if (event.origin !== 'https://embedmaster.link') return;
    const data = event.data as
      | { source?: string; event?: string; info?: unknown }
      | undefined;
    if (!data || data.source !== 'embedmaster_player') return;

    if (typeof data.event === 'string') {
      handlers.onEvent?.(data.event, data.info);
      if (data.event === 'play') handlers.onPlay?.();
      if (data.event === 'pause') handlers.onPause?.();
    }
  };

  window.addEventListener('message', onMessage);
  return () => window.removeEventListener('message', onMessage);
}
