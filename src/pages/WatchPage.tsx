import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Info, ListPlus, Play } from 'lucide-react';
import type { Episode, MediaType, PlaybackSource, SubtitleTrack, Title } from '../types';
import { getEpisodes, getTitle } from '../lib/catalog';
import { fetchPlaybackSources, fetchSubtitleTracks, getDemoSources, getSources } from '../lib/playerSources';
import { hasBackend } from '../lib/env';
import { getProgress, progressKey, saveProgress } from '../lib/progress';
import { track } from '../lib/analytics';
import { formatRuntime, mediaLabel, usePageTitle, watchHref } from '../lib/format';
import { useWatchlist } from '../context/WatchlistContext';
import { VideoPlayer } from '../components/player/VideoPlayer';
import { Badge } from '../components/ui/Badge';
import { Button, buttonStyles } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { Skeleton } from '../components/ui/Skeleton';

export default function WatchPage() {
  const { type: typeParam, id: idParam } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const type: MediaType = typeParam === 'tv' ? 'tv' : 'movie';
  const id = Number(idParam);
  const season = type === 'tv' ? Math.max(1, Number(searchParams.get('s') ?? 1) || 1) : undefined;
  const episode = type === 'tv' ? Math.max(1, Number(searchParams.get('e') ?? 1) || 1) : undefined;
  const [title, setTitle] = useState<Title | null>(null);
  const [episodes, setEpisodes] = useState<Episode[]>([]);
  const [loading, setLoading] = useState(true);
  const [finished, setFinished] = useState(false);
  const [remoteSources, setRemoteSources] = useState<PlaybackSource[]>([]);
  const [tracks, setTracks] = useState<SubtitleTrack[]>([]);
  const [remoteNotice, setRemoteNotice] = useState(false);
  const lastSaveRef = useRef(0);
  const { has, toggle } = useWatchlist();
  const resume = getProgress(type, id, season, episode);
  usePageTitle(title ? `Watch ${title.title}` : 'Watch');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setFinished(false);
    void Promise.all([getTitle(type, id), type === 'tv' ? getEpisodes('tv', id, season ?? 1) : Promise.resolve([])])
      .then(([item, eps]) => { if (!active) return; setTitle(item); setEpisodes(eps); setLoading(false); if (item) track('title_play', { title: item.title, type, id, ...(type === 'tv' ? { season: season ?? 1, episode: episode ?? 1 } : {}) }); })
      .catch((error) => { console.error('[watch] failed', error); if (active) setLoading(false); });
    return () => { active = false; };
  }, [type, id, season, episode]);

  useEffect(() => {
    if (!hasBackend()) return;
    let active = true;
    void Promise.all([
      fetchPlaybackSources(type, id, season, episode),
      fetchSubtitleTracks(type, id, season, episode),
    ]).then(([sources, subtitleTracks]) => {
      if (!active) return;
      setRemoteSources(sources ?? []);
      setTracks(subtitleTracks);
      setRemoteNotice(!sources);
    });
    return () => { active = false; };
  }, [type, id, season, episode]);

  if (loading) return <div className="pt-24"><div className="mx-auto max-w-[1400px] px-4 sm:px-6 lg:px-10"><Skeleton className="aspect-video w-full" /><Skeleton className="mt-6 h-8 w-64" /></div></div>;
  if (!title) return <div className="mx-auto max-w-2xl px-4 pt-28"><EmptyState icon={Info} title="Title unavailable" description="We couldn’t resolve this title for playback." action={<Link to="/browse" className={buttonStyles('secondary')}>Back to Browse</Link>} /></div>;

  const sources = remoteSources.length > 0
    ? [...remoteSources, ...getDemoSources(type, id, season, episode)]
    : getSources(type, id, season, episode);
  const inList = has(type, id);
  const nextEpisode = (() => {
    if (type !== 'tv' || !title.seasons) return null;
    const currentIndex = episodes.findIndex((e) => e.episode === (episode ?? 1));
    if (currentIndex >= 0 && currentIndex < episodes.length - 1) return episodes[currentIndex + 1];
    const currentSeasonIndex = title.seasons.findIndex((s) => s.seasonNumber === (season ?? 1));
    const nextSeason = title.seasons[currentSeasonIndex + 1];
    if (nextSeason) {
      return { season: nextSeason.seasonNumber, episode: 1 } as Pick<Episode, 'season' | 'episode'>;
    }
    return null;
  })();

  const handleProgress = (currentTime: number, duration: number) => {
    const now = Date.now();
    if (now - lastSaveRef.current < 4000) return;
    lastSaveRef.current = now;
    saveProgress({ key: progressKey(type, id, season, episode), type, id, title: title.title, posterUrl: title.posterUrl, season: type === 'tv' ? season : null, episode: type === 'tv' ? episode : null, currentTime, duration, updatedAt: now });
  };

  const subtitle = type === 'tv' ? `Season ${season} · Episode ${episode}` : `${title.year ?? ''}${title.runtime ? ` · ${formatRuntime(title.runtime)}` : ''}`;
  const demo = sources.some((source) => source.id.startsWith('demo-'));

  return <div className="bg-ink-950 pb-16 pt-20 sm:pt-24"><div className="mx-auto max-w-[1400px] px-0 sm:px-6 lg:px-10"><Link to={`/view/${type}/${id}`} className="mx-4 mb-3 inline-flex items-center gap-2 text-sm text-fog-400 hover:text-mint-300 sm:mx-0"><ArrowLeft className="h-4 w-4" />{title.title}</Link><VideoPlayer key={`${type}-${id}-${season ?? 0}-${episode ?? 0}`} sources={sources} title={title.title} subtitle={subtitle} posterUrl={title.backdropUrl ?? title.posterUrl} backHref={`/view/${type}/${id}`} backLabel="Back to title" tracks={tracks} startAt={resume?.currentTime ?? 0} onProgress={handleProgress} onEnded={() => { setFinished(true); saveProgress({ key: progressKey(type, id, season, episode), type, id, title: title.title, posterUrl: title.posterUrl, season: type === 'tv' ? season : null, episode: type === 'tv' ? episode : null, currentTime: 1, duration: 1, updatedAt: Date.now() }); }} /></div>

    <div className="mx-auto mt-6 max-w-[1400px] px-4 sm:px-6 lg:px-10"><div className="grid gap-6 lg:grid-cols-[1fr_340px]"><section><div className="flex flex-wrap gap-2"><Badge tone="mint">{mediaLabel(type)}</Badge>{title.year ? <Badge>{title.year}</Badge> : null}<Badge>★ {title.rating.toFixed(1)}</Badge>{demo ? <Badge tone="amber">Demo playback</Badge> : null}</div><h1 className="mt-4 font-display text-2xl font-bold text-white sm:text-3xl">{title.title}</h1><p className="mt-3 max-w-3xl text-sm leading-relaxed text-fog-400">{title.overview}</p><div className="mt-5 flex flex-wrap gap-2"><Link to={`/view/${type}/${id}`} className={buttonStyles('secondary', 'sm')}>More info</Link><Button variant={inList ? 'outline' : 'secondary'} size="sm" onClick={() => void toggle({ type, id, title: title.title, posterUrl: title.posterUrl, year: title.year, rating: title.rating })}><ListPlus className="h-4 w-4" />{inList ? 'In My List' : 'My List'}</Button></div><p className="mt-6 rounded-xl bg-white/[0.03] p-3 text-xs leading-relaxed text-fog-500 ring-1 ring-white/[0.06]">Demo streams are public sample videos for evaluation. Real licensed streams are added through <code>VITE_API_URL</code> and `playerSources.ts`.</p><p className="mt-3 text-xs text-fog-600">Shortcuts: Space/K play · F fullscreen · M mute · ←/→ seek 10s · Esc close settings</p></section>

    <aside>{finished ? <div className="rounded-2xl bg-mint-500/[0.08] p-5 ring-1 ring-mint-500/25"><CheckCircle2 className="h-6 w-6 text-mint-400" /><h2 className="mt-3 font-display text-lg font-semibold text-white">Finished</h2>{type === 'movie' ? <p className="mt-2 text-sm text-fog-400">You reached the end of this film.</p> : nextEpisode ? <button type="button" onClick={() => navigate(watchHref('tv', id, nextEpisode.season, nextEpisode.episode))} className={buttonStyles('primary', 'sm', 'mt-4')}>Play next episode <Play className="h-4 w-4 fill-current" /></button> : null}</div> : nextEpisode ? <div className="rounded-2xl bg-white/[0.03] p-5 ring-1 ring-white/[0.06]"><p className="text-xs font-semibold uppercase tracking-[0.18em] text-mint-400">Up next</p><h2 className="mt-2 font-display text-lg font-semibold text-white">Season {nextEpisode.season} · Episode {nextEpisode.episode}</h2><button type="button" onClick={() => navigate(watchHref('tv', id, nextEpisode.season, nextEpisode.episode))} className={buttonStyles('primary', 'sm', 'mt-4')}>Play next episode <Play className="h-4 w-4 fill-current" /></button></div> : null}</aside></div></div></div>;
}
