import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Hls from 'hls.js';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Loader2,
  Maximize,
  Minimize,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Server,
  Settings,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { PlaybackSource, SubtitleTrack } from '../../types';
import { clamp, cn, formatClock } from '../../lib/format';
import { sendEmbedMasterCommand } from '../../lib/embedmasterBridge';
import {
  clearProviderFailure,
  markProviderFailed,
  type StreamProviderId,
} from '../../lib/streamProviders';
import { EmbedPlayer } from './EmbedPlayer';

interface VideoPlayerProps {
  sources: PlaybackSource[];
  title: string;
  subtitle?: string;
  posterUrl?: string | null;
  backHref: string;
  backLabel?: string;
  startAt?: number;
  onProgress?: (currentTime: number, duration: number) => void;
  onEnded?: () => void;
  tracks?: SubtitleTrack[];
}

const SPEEDS = [0.75, 1, 1.25, 1.5, 2];
const HIDE_DELAY = 2800;

export function VideoPlayer({
  sources,
  title,
  subtitle,
  posterUrl,
  backHref,
  backLabel = 'Back',
  startAt = 0,
  onProgress,
  onEnded,
  tracks = [],
}: VideoPlayerProps) {
  const [activeId, setActiveId] = useState(sources[0]?.id ?? '');
  const [failedIds, setFailedIds] = useState<string[]>([]);
  const [retryNonce, setRetryNonce] = useState(0);

  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [volume, setVolume] = useState(0.85);
  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [serverOpen, setServerOpen] = useState(false);
  const [switchNotice, setSwitchNotice] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [captionEnabled, setCaptionEnabled] = useState(() => localStorage.getItem('moviemint:captions-enabled') === 'true');
  const [captionLang, setCaptionLang] = useState(() => localStorage.getItem('moviemint:captions-lang') ?? '');
  const [captionSize, setCaptionSize] = useState<'sm' | 'md' | 'lg'>(() => (localStorage.getItem('moviemint:captions-size') as 'sm' | 'md' | 'lg') ?? 'md');
  const [qualityLevels, setQualityLevels] = useState<Array<{ index: number; label: string }>>([]);
  const [quality, setQuality] = useState(-1);
  const [preferredQuality, setPreferredQuality] = useState<'Auto' | '4K' | '1080p' | '720p'>('Auto');

  const videoRef = useRef<HTMLVideoElement>(null);
  const embedIframeRef = useRef<HTMLIFrameElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const startAppliedRef = useRef(false);
  const failedRef = useRef<Set<string>>(new Set());
  const failRef = useRef<(reason: string) => void>(() => {});

  const onProgressRef = useRef(onProgress);
  onProgressRef.current = onProgress;
  const onEndedRef = useRef(onEnded);
  onEndedRef.current = onEnded;
  const speedRef = useRef(speed);
  speedRef.current = speed;

  const activeSource = useMemo(
    () => sources.find((s) => s.id === activeId) ?? sources[0],
    [sources, activeId]
  );

  const failSource = useCallback(
    (sourceId: string, reason: string) => {
      failedRef.current.add(sourceId);
      setFailedIds(Array.from(failedRef.current));
      if (sourceId.startsWith('embed-')) {
        const providerId = sourceId.replace('embed-', '') as StreamProviderId;
        markProviderFailed(providerId);
      }
      const next = sources.find((s) => !failedRef.current.has(s.id));
      if (next && next.id !== sourceId) {
        const failedLabel = sources.find((s) => s.id === sourceId)?.label ?? sourceId;
        setSwitchNotice(`${failedLabel} unavailable — switched to ${next.label}`);
        setActiveId(next.id);
        return;
      }
      setError(reason);
      setLoading(false);
      setPlaying(false);
    },
    [sources]
  );

  /* --------------------------- source setup --------------------------- */
  useEffect(() => {
    const video = videoRef.current;
    if (!activeSource) return;
    if (activeSource.kind === 'embed') {
      setLoading(false);
      setError(null);
      return;
    }
    if (!video) return;

    let cancelled = false;
    startAppliedRef.current = false;
    setError(null);
    setLoading(true);
    setCurrent(0);
    setDuration(0);
    setBuffered(0);
    setPlaying(false);
    setSettingsOpen(false);

    const failCurrent = (reason: string) => {
      if (cancelled) return;
      failSource(activeSource.id, reason);
    };
    failRef.current = failCurrent;

    // Reset the media element before attaching a new source.
    video.pause();
    video.removeAttribute('src');
    video.load();

    let hls: Hls | null = null;
    const source = activeSource;

    if (source.kind === 'hls') {
      if (Hls.isSupported()) {
        hls = new Hls({ enableWorker: true, backBufferLength: 90 });
        hlsRef.current = hls;
        let recoveredMedia = false;
        hls.on(Hls.Events.ERROR, (_event, data) => {
          if (!data.fatal) return;
          if (data.type === Hls.ErrorTypes.MEDIA_ERROR && !recoveredMedia) {
            recoveredMedia = true;
            try {
              hls?.recoverMediaError();
              return;
            } catch {
              /* fall through to failover */
            }
          }
          failCurrent('This stream could not be loaded. Trying another source…');
        });
        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          const levels = hls?.levels ?? [];
          setQualityLevels(levels.map((level, index) => ({ index, label: level.height ? `${level.height}p` : `Level ${index + 1}` })));
        });
        hls.on(Hls.Events.LEVEL_SWITCHED, (_event, data) => setQuality(data.level));
        hls.loadSource(source.url);
        hls.attachMedia(video);
      } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = source.url;
      } else {
        failCurrent('HLS playback is not supported in this browser.');
        return;
      }
    } else {
      video.src = source.url;
    }

    return () => {
      cancelled = true;
      if (hls) {
        hls.destroy();
        if (hlsRef.current === hls) hlsRef.current = null;
      }
    };
  }, [activeSource, sources, retryNonce]);

  /* --------------------- apply volume / speed props -------------------- */
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.volume = clamp(volume, 0, 1);
    video.muted = muted;
    video.playbackRate = speed;
  }, [volume, muted, speed, activeSource?.id]);

  /* ------------------------- controls autohide ------------------------- */
  const scheduleHide = useCallback(() => {
    setControlsVisible(true);
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    hideTimerRef.current = window.setTimeout(() => {
      const v = videoRef.current;
      if (v && !v.paused) setControlsVisible(false);
    }, HIDE_DELAY);
  }, []);

  useEffect(() => {
    if (!playing) {
      setControlsVisible(true);
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    } else {
      scheduleHide();
    }
    return () => {
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    };
  }, [playing, scheduleHide]);

  useEffect(() => {
    if (!switchNotice) return;
    const t = window.setTimeout(() => setSwitchNotice(null), 4000);
    return () => window.clearTimeout(t);
  }, [switchNotice]);

  useEffect(() => {
    const onChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  /* ----------------------------- actions ------------------------------ */
  const togglePlay = useCallback(() => {
    if (activeSource?.kind === 'embed') {
      if (activeSource.id === 'embed-embedmaster') {
        sendEmbedMasterCommand(embedIframeRef.current, playing ? 'pause' : 'play');
      }
      return;
    }
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      void video.play().catch(() => {
        /* autoplay / play interruption — stay paused */
      });
    } else {
      video.pause();
    }
    scheduleHide();
  }, [activeSource?.id, activeSource?.kind, playing, scheduleHide]);

  const seekTo = useCallback((value: number) => {
    if (activeSource?.kind === 'embed') {
      if (activeSource.id === 'embed-embedmaster') {
        sendEmbedMasterCommand(embedIframeRef.current, 'seek', Math.max(0, value));
      }
      return;
    }
    const video = videoRef.current;
    if (!video || !Number.isFinite(video.duration)) return;
    const next = clamp(value, 0, video.duration);
    video.currentTime = next;
    setCurrent(next);
  }, [activeSource?.id, activeSource?.kind]);

  const skip = useCallback(
    (delta: number) => {
      if (activeSource?.kind === 'embed') {
        if (activeSource.id === 'embed-embedmaster') {
          sendEmbedMasterCommand(embedIframeRef.current, 'seek', Math.max(0, current + delta));
        }
        return;
      }
      const video = videoRef.current;
      if (!video) return;
      seekTo(video.currentTime + delta);
    },
    [activeSource?.id, activeSource?.kind, current, seekTo]
  );

  const toggleFullscreen = useCallback(() => {
    if (activeSource?.id === 'embed-embedmaster') {
      sendEmbedMasterCommand(embedIframeRef.current, 'fullscreen');
      return;
    }
    const el = containerRef.current;
    const video = videoRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen();
      return;
    }
    if (el.requestFullscreen) {
      void el.requestFullscreen().catch(() => {});
    } else if (video) {
      const iosVideo = video as HTMLVideoElement & { webkitEnterFullscreen?: () => void };
      iosVideo.webkitEnterFullscreen?.();
    }
  }, [activeSource?.id]);

  const retry = useCallback(() => {
    failedRef.current = new Set();
    setFailedIds([]);
    setError(null);
    setRetryNonce((n) => n + 1);
  }, []);

  const selectSource = useCallback((source: PlaybackSource) => {
    failedRef.current.delete(source.id);
    setFailedIds(Array.from(failedRef.current));
    setSettingsOpen(false);
    if (source.id === activeId) {
      setRetryNonce((n) => n + 1);
    } else {
      setActiveId(source.id);
    }
  }, [activeId]);

  /* ----------------------------- shortcuts ---------------------------- */
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.closest('input, textarea, select, button, a') || target.isContentEditable)
      ) {
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const key = event.key.toLowerCase();
      if (key === ' ' || key === 'k') {
        event.preventDefault();
        togglePlay();
      } else if (key === 'f') {
        event.preventDefault();
        toggleFullscreen();
      } else if (key === 'm') {
        setMuted((m) => {
          const next = !m;
          if (activeSource?.id === 'embed-embedmaster') {
            sendEmbedMasterCommand(embedIframeRef.current, next ? 'mute' : 'unmute');
          }
          return next;
        });
      } else if (key === 'arrowright') {
        event.preventDefault();
        skip(10);
      } else if (key === 'arrowleft') {
        event.preventDefault();
        skip(-10);
      } else if (key === 'escape') {
        setSettingsOpen(false);
        setServerOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [togglePlay, toggleFullscreen, skip]);

  /* ------------------------- video DOM events ------------------------- */
  const handleLoadedMetadata = () => {
    const video = videoRef.current;
    if (!video) return;
    const dur = Number.isFinite(video.duration) ? video.duration : 0;
    setDuration(dur);
    video.playbackRate = speedRef.current;
    if (!startAppliedRef.current) {
      startAppliedRef.current = true;
      if (startAt > 4 && dur > 0 && startAt < dur - 8) {
        video.currentTime = startAt;
        setCurrent(startAt);
      }
    }
    void video.play().catch(() => {
      /* autoplay may be blocked; user presses play */
    });
  };

  const handleTimeUpdate = () => {
    const video = videoRef.current;
    if (!video) return;
    const t = video.currentTime;
    setCurrent(t);
    onProgressRef.current?.(t, Number.isFinite(video.duration) ? video.duration : 0);
  };

  const handleProgress = () => {
    const video = videoRef.current;
    if (!video || !video.duration) return;
    let end = 0;
    for (let i = 0; i < video.buffered.length; i++) {
      end = Math.max(end, video.buffered.end(i));
    }
    setBuffered(clamp((end / video.duration) * 100, 0, 100));
  };

  const handleVideoError = () => {
    if (activeSource?.kind === 'embed') return;
    const video = videoRef.current;
    if (video && !video.error && !video.currentSrc) return;
    failRef.current('Playback failed for this source. Trying another…');
  };

  /* ------------------------------ render ------------------------------ */
  if (!activeSource) {
    return (
      <div className="flex aspect-video w-full items-center justify-center rounded-2xl bg-ink-800 text-sm text-fog-400">
        No playback source is available for this title.
      </div>
    );
  }

  const pct = duration > 0 ? clamp((current / duration) * 100, 0, 100) : 0;
  const rangeBg = `linear-gradient(to right, #3fe6a5 0%, #3fe6a5 ${pct}%, rgba(255,255,255,0.38) ${pct}%, rgba(255,255,255,0.38) ${Math.max(
    pct,
    buffered
  )}%, rgba(255,255,255,0.18) ${Math.max(pct, buffered)}%, rgba(255,255,255,0.18) 100%)`;
  const volBg = `linear-gradient(to right, #3fe6a5 0%, #3fe6a5 ${(muted ? 0 : volume) * 100}%, rgba(255,255,255,0.2) ${
    (muted ? 0 : volume) * 100
  }%, rgba(255,255,255,0.2) 100%)`;
  const isEmbed = activeSource.kind === 'embed';
  const showControls = !isEmbed && (controlsVisible || !playing || settingsOpen || Boolean(error));

  return (
    <div
      ref={containerRef}
      onMouseMove={() => {
        if (playing) scheduleHide();
      }}
      onMouseLeave={() => {
        if (playing && !settingsOpen) setControlsVisible(false);
      }}
      className={cn(
        'group/player relative isolate w-full select-none overflow-hidden bg-black',
        isFullscreen ? 'h-screen w-screen' : 'aspect-video rounded-2xl ring-1 ring-white/10'
      )}
    >
      {isEmbed ? (
        <EmbedPlayer
          sourceId={activeSource.id}
          url={activeSource.url}
          title={title}
          iframeRef={embedIframeRef}
          onLoaded={() => {
            if (activeSource.id.startsWith('embed-')) {
              clearProviderFailure(activeSource.id.replace('embed-', '') as StreamProviderId);
            }
          }}
          onFailed={(reason) => failSource(activeSource.id, reason)}
          onPlayStateChange={(isPlaying) => setPlaying(isPlaying)}
        />
      ) : (
        <video
          ref={videoRef}
          poster={posterUrl ?? undefined}
          playsInline
          preload="metadata"
          className="absolute inset-0 h-full w-full object-contain"
          onLoadedMetadata={handleLoadedMetadata}
          onDurationChange={() => {
            const d = videoRef.current?.duration;
            if (d && Number.isFinite(d)) setDuration(d);
          }}
          onTimeUpdate={handleTimeUpdate}
          onProgress={handleProgress}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onPlaying={() => {
            setPlaying(true);
            setLoading(false);
          }}
          onCanPlay={() => setLoading(false)}
          onWaiting={() => setLoading(true)}
          onEnded={() => {
            setPlaying(false);
            setControlsVisible(true);
            onEndedRef.current?.();
          }}
          onError={handleVideoError}
          onClick={togglePlay}
        >
          {tracks.map((track) => (
            <track
              key={track.id}
              kind="captions"
              src={track.url}
              srcLang={track.language}
              label={track.label}
              onError={() => setError('A caption track could not be loaded.')}
            />
          ))}
        </video>
      )}

      {/* Click surface for toggling playback (ignores the iframe case) */}
      {!isEmbed ? (
        <button
          type="button"
          aria-label={playing ? 'Pause video' : 'Play video'}
          onClick={() => {
            if (settingsOpen) {
              setSettingsOpen(false);
              return;
            }
            togglePlay();
          }}
          className="absolute inset-0 z-0 cursor-pointer bg-transparent"
          tabIndex={-1}
        />
      ) : null}

      {/* Top gradient + title bar */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 h-24 bg-gradient-to-b from-black/80 to-transparent" />
      <div className="absolute inset-x-0 top-0 z-30 flex items-start justify-between gap-3 p-3 sm:p-4">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            to={backHref}
            data-moviemint-nav="true"
            aria-label={backLabel}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-black/45 text-white ring-1 ring-white/15 backdrop-blur-md transition hover:bg-white/15"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden />
          </Link>
          <div className="min-w-0">
            <p className="truncate font-display text-sm font-semibold text-white sm:text-base">{title}</p>
            {subtitle ? <p className="truncate text-xs text-fog-300">{subtitle}</p> : null}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setServerOpen((open) => !open);
              setSettingsOpen(false);
            }}
            aria-label="Select server"
            aria-expanded={serverOpen}
            className="inline-flex h-10 items-center gap-2 rounded-full bg-black/55 px-3.5 text-xs font-semibold text-white ring-1 ring-white/15 backdrop-blur-md transition hover:bg-white/15"
          >
            <Server className="h-4 w-4 text-amber-400" aria-hidden />
            <span className="hidden sm:inline">{activeSource.label}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSettingsOpen((open) => !open);
              setServerOpen(false);
            }}
            aria-label="Playback settings"
            aria-expanded={settingsOpen}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-black/45 text-white ring-1 ring-white/15 backdrop-blur-md transition hover:bg-white/15"
          >
            <Settings className={cn('h-[18px] w-[18px] transition-transform', settingsOpen && 'rotate-45')} aria-hidden />
          </button>
        </div>
      </div>

      {switchNotice ? (
        <div className="pointer-events-none absolute left-1/2 top-16 z-30 -translate-x-1/2 rounded-full bg-black/80 px-3.5 py-1.5 text-xs font-medium text-amber-300 ring-1 ring-amber-400/30 backdrop-blur-md">
          {switchNotice}
        </div>
      ) : null}

      {/* Center overlay: loading / error / big play */}
      {!isEmbed && error ? (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/70 p-6">
          <div className="max-w-sm rounded-2xl bg-ink-900/95 p-6 text-center ring-1 ring-white/10">
            <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-rose-500/15 text-rose-300">
              <AlertTriangle className="h-5 w-5" aria-hidden />
            </div>
            <p className="mt-3 font-display text-base font-semibold text-white">Playback interrupted</p>
            <p className="mt-1 text-sm text-fog-400">{error}</p>
            <button
              type="button"
              onClick={retry}
              className="mt-4 inline-flex h-10 items-center justify-center gap-2 rounded-full bg-mint-500 px-5 text-sm font-semibold text-ink-950 transition hover:bg-mint-400"
            >
              <RotateCcw className="h-4 w-4" aria-hidden /> Try again
            </button>
          </div>
        </div>
      ) : null}

      {!isEmbed && !error && !playing && !loading ? (
        <button
          type="button"
          onClick={togglePlay}
          aria-label="Play video"
          className="absolute left-1/2 top-1/2 z-20 grid h-16 w-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-mint-500 text-ink-950 shadow-2xl shadow-mint-500/30 transition hover:scale-105 hover:bg-mint-400 sm:h-20 sm:w-20"
        >
          <Play className="h-7 w-7 translate-x-[2px] fill-current sm:h-8 sm:w-8" aria-hidden />
        </button>
      ) : null}

      {!isEmbed && !error && loading ? (
        <div className="pointer-events-none absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2">
          <Loader2 className="h-10 w-10 animate-spin text-mint-400" aria-hidden />
        </div>
      ) : null}

      {/* Bottom controls */}
      {showControls && !isEmbed ? (
        <div className="absolute inset-x-0 bottom-0 z-30 bg-gradient-to-t from-black/95 via-black/70 to-transparent px-3 pb-3 pt-12 sm:px-4 sm:pb-4">
          <div className="flex items-center gap-2">
            <input
              type="range"
              min={0}
              max={duration || 0}
              step={0.1}
              value={Math.min(current, duration || 0)}
              onChange={(e) => seekTo(Number(e.target.value))}
              aria-label="Seek"
              disabled={!duration}
              className="mm-range flex-1"
              style={{ background: rangeBg }}
            />
          </div>

          <div className="mt-2.5 flex items-center gap-1 sm:gap-2">
            <button
              type="button"
              onClick={togglePlay}
              aria-label={playing ? 'Pause' : 'Play'}
              className="grid h-10 w-10 place-items-center rounded-full text-white transition hover:bg-white/10"
            >
              {playing ? (
                <Pause className="h-5 w-5 fill-current" aria-hidden />
              ) : (
                <Play className="h-5 w-5 translate-x-[1px] fill-current" aria-hidden />
              )}
            </button>
            <button
              type="button"
              onClick={() => skip(-10)}
              aria-label="Back 10 seconds"
              className="grid h-10 w-10 place-items-center rounded-full text-fog-200 transition hover:bg-white/10 hover:text-white"
            >
              <RotateCcw className="h-5 w-5" aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => skip(10)}
              aria-label="Forward 10 seconds"
              className="grid h-10 w-10 place-items-center rounded-full text-fog-200 transition hover:bg-white/10 hover:text-white"
            >
              <RotateCw className="h-5 w-5" aria-hidden />
            </button>

            <div className="hidden items-center gap-1.5 sm:flex">
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                aria-label={muted ? 'Unmute' : 'Mute'}
                className="grid h-10 w-10 place-items-center rounded-full text-fog-200 transition hover:bg-white/10 hover:text-white"
              >
                {muted || volume === 0 ? (
                  <VolumeX className="h-5 w-5" aria-hidden />
                ) : (
                  <Volume2 className="h-5 w-5" aria-hidden />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={muted ? 0 : volume}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setVolume(v);
                  if (v > 0) setMuted(false);
                }}
                aria-label="Volume"
                className="mm-range w-20"
                style={{ background: volBg }}
              />
            </div>

            <span className="ml-1 text-xs font-medium tabular-nums text-fog-200 sm:ml-2 sm:text-[13px]">
              {formatClock(current)} <span className="text-fog-600">/</span> {formatClock(duration)}
            </span>

            <div className="ml-auto flex items-center gap-1">
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                aria-label={muted ? 'Unmute' : 'Mute'}
                className="grid h-10 w-10 place-items-center rounded-full text-fog-200 transition hover:bg-white/10 hover:text-white sm:hidden"
              >
                {muted || volume === 0 ? (
                  <VolumeX className="h-5 w-5" aria-hidden />
                ) : (
                  <Volume2 className="h-5 w-5" aria-hidden />
                )}
              </button>
              <span className="hidden rounded-md bg-white/10 px-1.5 py-0.5 text-[11px] font-semibold text-fog-200 sm:inline">
                {speed}x
              </span>
              <button
                type="button"
                onClick={toggleFullscreen}
                aria-label={isFullscreen ? 'Exit full screen' : 'Enter full screen'}
                className="grid h-10 w-10 place-items-center rounded-full text-fog-200 transition hover:bg-white/10 hover:text-white"
              >
                {isFullscreen ? (
                  <Minimize className="h-5 w-5" aria-hidden />
                ) : (
                  <Maximize className="h-5 w-5" aria-hidden />
                )}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Server selector modal (2-column grid matching Server UI) */}
      {serverOpen ? (
        <div
          className="absolute inset-0 z-40 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
          onClick={() => setServerOpen(false)}
        >
          <div
            className="w-full max-w-[460px] rounded-2xl bg-[#0b1b17]/95 p-5 shadow-2xl ring-1 ring-white/15 backdrop-blur-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <p className="font-display text-base font-semibold text-white">Server</p>
              <button
                type="button"
                onClick={() => setServerOpen(false)}
                aria-label="Close server menu"
                className="grid h-8 w-8 place-items-center rounded-full bg-white/[0.06] text-fog-300 transition hover:bg-white/15 hover:text-white"
              >
                ✕
              </button>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {sources.map((source) => {
                const selected = source.id === activeSource.id;
                const failed = failedIds.includes(source.id) || failedRef.current.has(source.id);
                return (
                  <button
                    key={source.id}
                    type="button"
                    onClick={() => {
                      setServerOpen(false);
                      setSwitchNotice(null);
                      selectSource(source);
                    }}
                    className={cn(
                      'flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-left text-sm transition ring-1',
                      selected
                        ? 'bg-mint-500/15 text-white ring-mint-400/70'
                        : 'bg-white/[0.04] text-fog-200 ring-white/10 hover:bg-white/[0.09]'
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-2 font-medium">
                      {selected ? (
                        <Play className="h-3 w-3 shrink-0 fill-mint-400 text-mint-400" aria-hidden />
                      ) : null}
                      <span className="truncate">{source.label}</span>
                      {failed ? (
                        <span className="text-[10px] text-rose-300">(Failed)</span>
                      ) : null}
                    </span>
                    {source.quality ? (
                      <span
                        className={cn(
                          'shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ring-1',
                          source.quality === '4K'
                            ? 'bg-amber-500/15 text-amber-300 ring-amber-400/60'
                            : 'bg-white/10 text-fog-200 ring-white/30'
                        )}
                      >
                        {source.quality}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}

      {/* Settings popover */}
      {settingsOpen ? (
        <div
          className="absolute right-3 top-16 z-40 w-[min(88vw,19rem)] animate-scale-in rounded-2xl bg-ink-900/95 p-3 shadow-2xl ring-1 ring-white/10 backdrop-blur-xl sm:right-4"
          onClick={(e) => e.stopPropagation()}
        >
          <p className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-fog-500">
            Playback source
          </p>
          <div className="space-y-1">
            {sources.map((source) => {
              const selected = source.id === activeSource.id;
              const failed = failedIds.includes(source.id) || failedRef.current.has(source.id);
              return (
                <button
                  key={source.id}
                  type="button"
                  onClick={() => selectSource(source)}
                  className={cn(
                    'flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm transition',
                    selected ? 'bg-mint-500/10 text-mint-200' : 'text-fog-200 hover:bg-white/[0.06]'
                  )}
                >
                  <span
                    className={cn(
                      'grid h-5 w-5 shrink-0 place-items-center rounded-full ring-1',
                      selected ? 'bg-mint-500 text-ink-950 ring-mint-500' : 'ring-white/20'
                    )}
                  >
                    {selected ? <Check className="h-3 w-3" strokeWidth={3} aria-hidden /> : null}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2 font-medium">
                      {source.label}
                      {source.quality ? (
                        <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-fog-300">
                          {source.quality}
                        </span>
                      ) : null}
                    </span>
                    {failed ? (
                      <span className="text-[11px] text-rose-300">Failed · click to retry</span>
                    ) : source.note ? (
                      <span className="line-clamp-1 text-[11px] text-fog-500">{source.note}</span>
                    ) : null}
                  </span>
                </button>
              );
            })}
          </div>

          <p className="mt-3 border-t border-white/[0.06] px-2 pt-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-fog-500">
            Speed
          </p>
          <div className="mt-1.5 flex flex-wrap gap-1.5 px-1">
            {SPEEDS.map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setSpeed(value)}
                className={cn(
                  'rounded-full px-3 py-1 text-xs font-semibold transition',
                  speed === value
                    ? 'bg-mint-500 text-ink-950'
                    : 'bg-white/[0.06] text-fog-200 hover:bg-white/[0.12]'
                )}
              >
                {value}x
              </button>
            ))}
          </div>

          <p className="mt-3 border-t border-white/[0.06] px-2 pt-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-fog-500">Captions</p>
          {tracks.length === 0 ? <p className="px-2 py-2 text-xs text-fog-500">No captions available</p> : <div className="mt-1 flex flex-wrap gap-1.5 px-1"><button type="button" onClick={() => { setCaptionEnabled(false); localStorage.setItem('moviemint:captions-enabled','false'); }} className={cn('rounded-full px-3 py-1 text-xs font-semibold', !captionEnabled ? 'bg-mint-500 text-ink-950' : 'bg-white/[0.06] text-fog-200')}>Off</button>{tracks.map((track) => <button key={track.id} type="button" onClick={() => { setCaptionEnabled(true); setCaptionLang(track.language); localStorage.setItem('moviemint:captions-enabled','true'); localStorage.setItem('moviemint:captions-lang',track.language); }} className={cn('rounded-full px-3 py-1 text-xs font-semibold', captionEnabled && captionLang === track.language ? 'bg-mint-500 text-ink-950' : 'bg-white/[0.06] text-fog-200')}>{track.label}</button>)}</div>}
          <p className="mt-3 border-t border-white/[0.06] px-2 pt-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-fog-500">Quality</p>
          {qualityLevels.length > 0 ? (
            <div className="mt-1 flex flex-wrap gap-1.5 px-1">
              <button
                type="button"
                onClick={() => {
                  setQuality(-1);
                  if (hlsRef.current) hlsRef.current.currentLevel = -1;
                }}
                className={cn(
                  'rounded-full px-3 py-1 text-xs font-semibold',
                  quality === -1 ? 'bg-mint-500 text-ink-950' : 'bg-white/[0.06] text-fog-200'
                )}
              >
                Auto
              </button>
              {qualityLevels.map((level) => (
                <button
                  key={level.index}
                  type="button"
                  onClick={() => {
                    setQuality(level.index);
                    if (hlsRef.current) hlsRef.current.currentLevel = level.index;
                  }}
                  className={cn(
                    'rounded-full px-3 py-1 text-xs font-semibold',
                    quality === level.index ? 'bg-mint-500 text-ink-950' : 'bg-white/[0.06] text-fog-200'
                  )}
                >
                  {level.label}
                </button>
              ))}
            </div>
          ) : (
            <div className="mt-1 space-y-1.5 px-1">
              <div className="flex flex-wrap gap-1.5">
                {(['Auto', '4K', '1080p', '720p'] as const).map((tier) => (
                  <button
                    key={tier}
                    type="button"
                    onClick={() => {
                      setPreferredQuality(tier);
                      if (tier === '4K') {
                        const fourK = sources.find((s) => s.quality === '4K');
                        if (fourK && fourK.id !== activeSource.id) selectSource(fourK);
                      }
                    }}
                    className={cn(
                      'rounded-full px-3 py-1 text-xs font-semibold',
                      preferredQuality === tier
                        ? 'bg-mint-500 text-ink-950'
                        : 'bg-white/[0.06] text-fog-200 hover:bg-white/[0.12]'
                    )}
                  >
                    {tier}
                  </button>
                ))}
              </div>
              {isEmbed ? (
                <p className="px-1 text-[11px] text-fog-500">
                  4K switches to a 4K server; in-stream resolution is also inside the embed player&apos;s gear icon.
                </p>
              ) : null}
            </div>
          )}
        </div>
      ) : null}

      {activeSource.kind === 'embed' || !showControls ? (
        <span className="sr-only" aria-live="polite">
          {playing ? 'Playing' : 'Paused'} — {title}
        </span>
      ) : null}
    </div>
  );
}
