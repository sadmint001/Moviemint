import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Hls from 'hls.js';
import { ArrowLeft, Radio, RefreshCw } from 'lucide-react';
import { buildLiveStreamUrl, decodeChannelParam } from '../lib/liveTv';
import { usePageTitle } from '../lib/format';
import { Button, buttonStyles } from '../components/ui/Button';

export default function LiveTvPlayerPage() {
  const { data } = useParams();
  const channel = data ? decodeChannelParam(decodeURIComponent(data)) : null;
  usePageTitle(channel ? `${channel.name} · Live TV` : 'Live TV Player');

  const videoRef = useRef<HTMLVideoElement>(null);
  const [useProxy, setUseProxy] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !channel) return;

    setError(null);
    const streamUrl = useProxy ? buildLiveStreamUrl(channel.url) : channel.url;
    let hls: Hls | null = null;

    if (Hls.isSupported()) {
      hls = new Hls({ enableWorker: true, liveSyncDurationCount: 3 });
      hls.on(Hls.Events.ERROR, (_event, errData) => {
        if (!errData.fatal) return;
        if (useProxy) {
          setUseProxy(false);
        } else {
          setError('Live stream is currently unavailable or offline.');
        }
      });
      hls.loadSource(streamUrl);
      hls.attachMedia(video);
    } else {
      video.src = streamUrl;
    }

    return () => {
      hls?.destroy();
    };
  }, [channel, useProxy]);

  if (!channel) {
    return (
      <div className="mx-auto max-w-xl px-4 pt-28 text-center">
        <p className="text-fog-300">Invalid live channel link.</p>
        <Link to="/live-tv" className={buttonStyles('primary', 'sm', 'mt-4')}>
          Back to Live TV
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1400px] px-4 pb-16 pt-24 sm:px-6 lg:px-10">
      <Link
        to="/live-tv"
        className="mb-4 inline-flex items-center gap-2 text-sm text-fog-400 hover:text-mint-300"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Live TV
      </Link>

      <div className="overflow-hidden rounded-2xl bg-black ring-1 ring-white/10">
        <div className="flex items-center justify-between border-b border-white/10 bg-ink-900 px-4 py-3">
          <div className="flex items-center gap-2">
            <Radio className="h-4 w-4 text-mint-400" />
            <span className="font-display text-sm font-semibold text-white">{channel.name}</span>
          </div>
          <span className="rounded-full bg-mint-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-mint-300">
            {useProxy ? 'Proxy HLS' : 'Direct HLS'}
          </span>
        </div>

        <div className="relative aspect-video bg-ink-950">
          <video
            ref={videoRef}
            controls
            autoPlay
            playsInline
            className="h-full w-full object-contain"
          />
          {error ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/80 p-6 text-center">
              <p className="text-sm text-fog-200">{error}</p>
              <Button
                variant="primary"
                size="sm"
                className="mt-4"
                onClick={() => setUseProxy((p) => !p)}
              >
                <RefreshCw className="h-4 w-4" />
                Retry {useProxy ? 'Direct' : 'Proxy'}
              </Button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
