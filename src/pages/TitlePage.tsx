import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Calendar, Clock, Download, Film, Play, Share2, Star, X } from 'lucide-react';
import type { Episode, MediaType, Title } from '../types';
import { getEpisodes, getSimilar, getTitle } from '../lib/catalog';
import { fetchOmdbRatings, type OmdbRatingData } from '../lib/integrations';
import { cn, formatDate, formatRuntime, formatVotes, mediaLabel, usePageTitle, watchHref } from '../lib/format';
import { track } from '../lib/analytics';
import { useWatchlist } from '../context/WatchlistContext';
import { useToast } from '../context/ToastContext';
import { Poster } from '../components/media/Poster';
import { ContentRow } from '../components/media/ContentRow';
import { TitleSocialSection } from '../components/media/TitleSocialSection';
import { DownloadPanel } from '../components/watch/DownloadPanel';
import { Badge } from '../components/ui/Badge';
import { Button, buttonStyles } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { Skeleton } from '../components/ui/Skeleton';

export default function TitlePage() {
  const { type: typeParam, id: idParam } = useParams();
  const type: MediaType = typeParam === 'tv' ? 'tv' : 'movie';
  const id = Number(idParam);
  const [title, setTitle] = useState<Title | null>(null);
  const [similar, setSimilar] = useState<Title[]>([]);
  const [episodes, setEpisodes] = useState<Episode[]>([]);
  const [selectedSeason, setSelectedSeason] = useState(1);
  const [omdb, setOmdb] = useState<OmdbRatingData | null>(null);
  const [loading, setLoading] = useState(true);
  const [trailerOpen, setTrailerOpen] = useState(false);
  const [downloadOpen, setDownloadOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const { has, toggle } = useWatchlist();
  const { toast } = useToast();
  usePageTitle(title?.title);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([getTitle(type, id), getSimilar(type, id)])
      .then(async ([item, related]) => {
        if (!active) return;
        setTitle(item);
        setSimilar(related);
        if (item?.type === 'tv') {
          const firstSeason = item.seasons?.[0]?.seasonNumber ?? 1;
          setSelectedSeason(firstSeason);
          const eps = await getEpisodes('tv', id, firstSeason);
          if (active) setEpisodes(eps);
        }
        if (item) {
          track('title_view', { title: item.title, type, id });
          void fetchOmdbRatings(item.imdbId, item.title).then((data) => {
            if (active) setOmdb(data);
          });
        }
        setLoading(false);
      })
      .catch((error) => { console.error('[title] failed', error); if (active) setLoading(false); });
    return () => { active = false; };
  }, [type, id]);

  useEffect(() => {
    if (!title || title.type !== 'tv') return;
    let active = true;
    getEpisodes('tv', id, selectedSeason).then((eps) => { if (active) setEpisodes(eps); });
    return () => { active = false; };
  }, [selectedSeason, id, title]);

  useEffect(() => {
    if (!trailerOpen) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setTrailerOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [trailerOpen]);

  if (loading) return (
    <div className="pt-24"><Skeleton className="h-[58vh] w-full rounded-none" /><div className="mx-auto max-w-[1400px] px-4 py-8 sm:px-6 lg:px-10"><Skeleton className="h-8 w-72" /><Skeleton className="mt-4 h-24 w-full max-w-3xl" /></div></div>
  );
  if (!title) return <div className="mx-auto max-w-2xl px-4 pt-28"><EmptyState icon={Film} title="Title not found" description="This scene is missing from the library." action={<Link to="/browse" className={buttonStyles('primary')}>Back to Browse</Link>} /></div>;

  const inList = has(title.type, title.id);
  const seasons = title.seasons ?? [{ seasonNumber: 1, name: 'Season 1', episodeCount: episodes.length, airDate: null }];
  const share = async () => {
    try { await navigator.clipboard.writeText(window.location.href); toast('Link copied to clipboard'); }
    catch { toast('Could not copy the link', 'error'); }
  };

  return (
    <div className="pb-16">
      <section className="relative min-h-[560px] overflow-hidden sm:min-h-[620px]">
        {title.backdropUrl ? <img src={title.backdropUrl} alt="" className="absolute inset-0 h-full w-full object-cover" /> : <div className="absolute inset-0"><Poster title={title.title} posterUrl={title.posterUrl} type={title.type} className="scale-125 blur-2xl opacity-35" /></div>}
        <div className="absolute inset-0 bg-gradient-to-r from-ink-950 via-ink-950/80 to-ink-950/25" /><div className="absolute inset-0 bg-gradient-to-t from-ink-950 via-transparent to-ink-950/20" />
        <div className="relative mx-auto flex min-h-[560px] max-w-[1400px] items-end px-4 pb-10 pt-28 sm:min-h-[620px] sm:px-6 lg:px-10">
          <div className="flex w-full flex-col gap-6 md:flex-row md:items-end">
            <div className="hidden h-[320px] w-[214px] shrink-0 overflow-hidden rounded-2xl shadow-2xl shadow-black/50 ring-1 ring-white/10 md:block"><Poster title={title.title} posterUrl={title.posterUrl} type={title.type} year={title.year} /></div>
            <div className="max-w-3xl animate-fade-up">
              <div className="flex flex-wrap gap-2"><Badge tone="mint">{mediaLabel(title.type)}</Badge>{title.year ? <Badge>{title.year}</Badge> : null}<Badge><Star className="h-3 w-3 fill-current" /> {title.rating.toFixed(1)}{title.voteCount ? ` · ${formatVotes(title.voteCount)} votes` : ''}</Badge>{omdb?.imdbRating ? <Badge>IMDb {omdb.imdbRating}</Badge> : null}{omdb?.rottenTomatoes ? <Badge>RT {omdb.rottenTomatoes}</Badge> : null}</div>
              <h1 className="mt-4 font-display text-4xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-6xl">{title.title}</h1>
              {title.tagline ? <p className="mt-2 text-lg text-fog-300">“{title.tagline}”</p> : null}
              <div className="mt-4 flex flex-wrap gap-2">{title.genres.map((genre) => <Link key={genre} to={`/browse?genre=${encodeURIComponent(genre)}`} className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs font-semibold text-fog-200 hover:border-mint-500/40 hover:text-mint-300">{genre}</Link>)}</div>
              <p className="mt-5 max-w-2xl text-sm leading-relaxed text-fog-300 sm:text-base">{title.overview}</p>
              <div className="mt-6 flex flex-wrap gap-2.5">
                <Link to={watchHref(title.type, title.id, 1, 1)} className={buttonStyles('primary', 'lg')}><Play className="h-5 w-5 fill-current" />{title.type === 'tv' ? 'Play S1 E1' : 'Play movie'}</Link>
                <Button variant="secondary" size="lg" onClick={() => setDownloadOpen(true)}><Download className="h-5 w-5" />Download</Button>
                <Button variant="secondary" size="lg" onClick={() => void toggle({ type: title.type, id: title.id, title: title.title, posterUrl: title.posterUrl, year: title.year, rating: title.rating })}>{inList ? 'In My List' : 'My List'}</Button>
                {title.trailerKey ? <Button variant="secondary" size="lg" onClick={() => setTrailerOpen(true)}>Trailer</Button> : null}
                <div className="relative">
                  <Button variant="secondary" size="icon" onClick={() => setShareOpen((v) => !v)} aria-label="Share"><Share2 className="h-5 w-5" /></Button>
                  {shareOpen ? (
                    <div className="absolute left-0 top-12 z-30 flex min-w-[160px] flex-col gap-1 rounded-xl bg-ink-900 p-2 shadow-xl ring-1 ring-white/10">
                      <button type="button" onClick={() => { void share(); setShareOpen(false); }} className="rounded-lg px-3 py-1.5 text-left text-xs text-fog-200 hover:bg-white/10">Copy link</button>
                      <a href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(title.title)}&url=${encodeURIComponent(window.location.href)}`} target="_blank" rel="noreferrer" className="rounded-lg px-3 py-1.5 text-xs text-fog-200 hover:bg-white/10">Share on X</a>
                      <a href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(window.location.href)}`} target="_blank" rel="noreferrer" className="rounded-lg px-3 py-1.5 text-xs text-fog-200 hover:bg-white/10">Facebook</a>
                      <a href={`https://wa.me/?text=${encodeURIComponent(`${title.title} ${window.location.href}`)}`} target="_blank" rel="noreferrer" className="rounded-lg px-3 py-1.5 text-xs text-fog-200 hover:bg-white/10">WhatsApp</a>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-[1400px] space-y-10 px-4 py-8 sm:px-6 lg:px-10">
        <section className="grid gap-3 rounded-2xl bg-white/[0.03] p-4 ring-1 ring-white/[0.06] sm:grid-cols-3"><div className="flex items-center gap-3"><Clock className="h-5 w-5 text-mint-400"/><div><p className="text-xs text-fog-500">Runtime</p><p className="text-sm font-semibold text-fog-100">{title.type === 'tv' ? `${title.seasons?.length ?? 1} season${(title.seasons?.length ?? 1) === 1 ? '' : 's'}` : formatRuntime(title.runtime)}</p></div></div><div className="flex items-center gap-3"><Calendar className="h-5 w-5 text-mint-400"/><div><p className="text-xs text-fog-500">Status</p><p className="text-sm font-semibold text-fog-100">{title.status || 'Available'}</p></div></div><div className="flex items-center gap-3"><Star className="h-5 w-5 text-mint-400"/><div><p className="text-xs text-fog-500">Audience</p><p className="text-sm font-semibold text-fog-100">{title.rating.toFixed(1)} / 10</p></div></div></section>

        {title.cast && title.cast.length > 0 ? <section><h2 className="mb-4 font-display text-xl font-semibold text-white">Cast</h2><div className="hide-scrollbar flex gap-3 overflow-x-auto"><>{title.cast.slice(0, 12).map((person) => <div key={person.id} className="w-36 shrink-0"><div className="aspect-[4/5] overflow-hidden rounded-xl bg-gradient-to-br from-mint-700 to-ink-800 ring-1 ring-white/[0.06]">{person.profileUrl ? <img src={person.profileUrl} alt={person.name} className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center font-display text-3xl font-bold text-mint-200">{person.name.split(' ').map((n) => n[0]).slice(0,2).join('').toUpperCase()}</div>}</div><p className="mt-2 truncate text-sm font-semibold text-fog-100">{person.name}</p><p className="truncate text-xs text-fog-500">{person.character}</p></div>)}</></div></section> : null}

        {title.type === 'tv' ? <section><h2 className="mb-4 font-display text-xl font-semibold text-white">Episodes</h2><div className="hide-scrollbar flex gap-2 overflow-x-auto pb-2">{seasons.map((season) => <button key={season.seasonNumber} type="button" onClick={() => setSelectedSeason(season.seasonNumber)} className={cn('shrink-0 rounded-full px-4 py-2 text-sm font-semibold', selectedSeason === season.seasonNumber ? 'bg-mint-500 text-ink-950' : 'bg-white/[0.06] text-fog-300 hover:text-white')}>{season.name}</button>)}</div><div className="mt-4 space-y-3">{episodes.map((episode) => <Link key={episode.id} to={`/watch/tv/${title.id}?s=${episode.season}&e=${episode.episode}`} className="group grid gap-3 rounded-2xl bg-white/[0.03] p-3 ring-1 ring-white/[0.06] transition hover:ring-mint-500/40 sm:grid-cols-[180px_1fr]"><div className="relative aspect-video overflow-hidden rounded-xl bg-gradient-to-br from-mint-700/60 to-ink-800">{episode.stillUrl ? <img src={episode.stillUrl} alt="" className="h-full w-full object-cover" /> : null}<span className="absolute bottom-2 left-2 grid h-8 w-8 place-items-center rounded-full bg-ink-950/80 text-xs font-bold text-mint-300">{episode.episode}</span></div><div className="min-w-0 py-1"><div className="flex items-start justify-between gap-3"><h3 className="font-display font-semibold text-fog-100 group-hover:text-mint-300">{episode.episode}. {episode.name}</h3><span className="shrink-0 text-xs text-fog-500">{episode.runtime ? formatRuntime(episode.runtime) : ''}</span></div>{episode.airDate ? <p className="mt-1 text-xs text-fog-500">{formatDate(episode.airDate)}</p> : null}<p className="mt-2 line-clamp-2 text-sm leading-relaxed text-fog-400">{episode.overview}</p></div></Link>)}</div></section> : null}

        <TitleSocialSection type={title.type} id={title.id} title={title.title} />

        <ContentRow heading="More like this" items={similar} />
      </div>

      {trailerOpen && title.trailerKey ? <div role="dialog" aria-modal="true" aria-label="Trailer" onMouseDown={(event) => { if (event.target === event.currentTarget) setTrailerOpen(false); }} className="fixed inset-0 z-[80] grid place-items-center bg-black/85 p-4 backdrop-blur-md"><div className="relative w-full max-w-5xl"><button type="button" onClick={() => setTrailerOpen(false)} aria-label="Close trailer" className="absolute -top-12 right-0 grid h-10 w-10 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20"><X className="h-5 w-5" /></button><div className="aspect-video overflow-hidden rounded-2xl bg-black ring-1 ring-white/10"><iframe title={`${title.title} trailer`} src={`https://www.youtube-nocookie.com/embed/${title.trailerKey}?autoplay=1&rel=0`} className="h-full w-full" allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen /></div></div></div> : null}

      {downloadOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Download options"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setDownloadOpen(false);
          }}
          className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-black/85 p-4 backdrop-blur-md"
        >
          <div className="relative w-full max-w-3xl rounded-2xl bg-ink-900 p-5 ring-1 ring-white/10">
            <button
              type="button"
              onClick={() => setDownloadOpen(false)}
              aria-label="Close download modal"
              className="absolute right-4 top-4 grid h-9 w-9 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20"
            >
              <X className="h-4 w-4" />
            </button>
            <DownloadPanel
              type={title.type}
              tmdbId={title.id}
              imdbId={title.imdbId}
              title={title.title}
              season={title.type === 'tv' ? selectedSeason : undefined}
              episode={title.type === 'tv' ? 1 : undefined}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}
