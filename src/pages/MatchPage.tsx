import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import Hls from 'hls.js';
import { ArrowLeft, ExternalLink, Play, Radio, Trophy } from 'lucide-react';
import { OFFICIAL_BROADCASTERS, type SportEvent } from '../lib/sports';
import { buildLiveStreamUrl } from '../lib/liveTv';
import { usePageTitle } from '../lib/format';
import { Button } from '../components/ui/Button';

export default function MatchPage() {
  const { id } = useParams();
  const location = useLocation();
  const event = (location.state as { event?: SportEvent } | null)?.event;
  usePageTitle(event ? event.name : `Match ${id ?? ''}`);

  const [streamUrl, setStreamUrl] = useState(event?.streamUrl ?? '');
  const [customInput, setCustomInput] = useState('');
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !streamUrl) return;
    const proxied = buildLiveStreamUrl(streamUrl);
    let hls: Hls | null = null;
    if (Hls.isSupported() && /\.m3u8/i.test(streamUrl)) {
      hls = new Hls({ enableWorker: true });
      hls.loadSource(proxied);
      hls.attachMedia(video);
    } else {
      video.src = proxied;
    }
    return () => {
      hls?.destroy();
    };
  }, [streamUrl]);

  return (
    <div className="mx-auto max-w-[1400px] px-4 pb-16 pt-24 sm:px-6 lg:px-10">
      <Link
        to="/sports"
        className="mb-4 inline-flex items-center gap-2 text-sm text-fog-400 hover:text-mint-300"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Sports
      </Link>

      <div className="rounded-2xl bg-white/[0.03] p-6 ring-1 ring-white/[0.08]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {event?.homeLogo ? (
              <img
                src={event.homeLogo}
                alt={event.homeTeam}
                className="h-10 w-10 rounded-full bg-white/[0.06] object-contain p-1 ring-1 ring-white/10"
              />
            ) : (
              <Trophy className="h-7 w-7 text-mint-400" />
            )}
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-mint-400">
                {event ? `${event.sport} · ${event.league}` : 'Live Match'}
              </p>
              <h1 className="font-display text-2xl font-bold text-white sm:text-3xl">
                {event ? `${event.homeTeam} vs ${event.awayTeam}` : `Match #${id}`}
              </h1>
            </div>
            {event?.awayLogo ? (
              <img
                src={event.awayLogo}
                alt={event.awayTeam}
                className="h-10 w-10 rounded-full bg-white/[0.06] object-contain p-1 ring-1 ring-white/10"
              />
            ) : null}
          </div>
          {event ? (
            <div className="text-right">
              <p className="font-display text-2xl font-extrabold text-mint-300">
                {event.homeScore} - {event.awayScore}
              </p>
              <p className="text-xs text-fog-400">{event.statusDetail}</p>
            </div>
          ) : null}
        </div>

        {/* Inline HLS player (when a live stream URL is present or provided) */}
        <div className="mt-6 overflow-hidden rounded-2xl bg-black ring-1 ring-white/10">
          {streamUrl ? (
            <video
              ref={videoRef}
              controls
              autoPlay
              playsInline
              className="aspect-video w-full object-contain"
            />
          ) : (
            <div className="flex aspect-video flex-col items-center justify-center p-6 text-center">
              <Radio className="h-10 w-10 text-mint-400" />
              <p className="mt-3 font-display text-base font-semibold text-white">
                No free public HLS stream attached to this fixture
              </p>
              <p className="mt-1 max-w-md text-xs text-fog-400">
                Paste a live M3U8/MP4 stream URL below to play via MovieMint&apos;s proxy, or use an official broadcaster link.
              </p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (customInput.trim()) setStreamUrl(customInput.trim());
                }}
                className="mt-4 flex w-full max-w-md gap-2"
              >
                <input
                  type="url"
                  value={customInput}
                  onChange={(e) => setCustomInput(e.target.value)}
                  placeholder="https://example.com/live.m3u8"
                  className="h-9 flex-1 rounded-xl bg-ink-900 px-3 text-xs text-fog-100 outline-none ring-1 ring-white/15 focus:ring-mint-500/50"
                />
                <Button type="submit" variant="primary" size="sm">
                  <Play className="h-3.5 w-3.5" />
                  Play
                </Button>
              </form>
            </div>
          )}
        </div>

        {/* Broadcaster deep links */}
        <div className="mt-6">
          <h2 className="font-display text-sm font-semibold uppercase tracking-[0.16em] text-fog-400">
            Official Broadcasters
          </h2>
          <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {OFFICIAL_BROADCASTERS.map((b) => (
              <a
                key={b.name}
                href={b.url}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-between rounded-xl bg-ink-950/60 px-3.5 py-2.5 text-xs font-semibold text-fog-200 ring-1 ring-white/[0.08] transition hover:bg-mint-500/10 hover:text-mint-300"
              >
                <span>{b.name}</span>
                <ExternalLink className="h-3.5 w-3.5 text-fog-500" />
              </a>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
