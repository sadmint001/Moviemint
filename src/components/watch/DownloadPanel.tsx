import { useEffect, useState } from 'react';
import { Download, ExternalLink, Link2, Loader2, Magnet, Play, RefreshCw } from 'lucide-react';
import type { MediaType } from '../../types';
import {
  getSignedStorageDownloadUrl,
  matchesDownloadQuality,
  prepareBackendStream,
  resolveTeraBoxLink,
  searchTorrentio,
  type DownloadQuality,
  type PreparedTorrentJob,
  type ScrapeCandidate,
  type TorrentResult,
} from '../../lib/downloads';
import { cn } from '../../lib/format';
import { Button } from '../ui/Button';

interface DownloadPanelProps {
  type: MediaType;
  tmdbId: number;
  imdbId?: string | null;
  title: string;
  season?: number;
  episode?: number;
  onPlayDirectUrl?: (url: string, label: string) => void;
}

const QUALITY_CHIPS: DownloadQuality[] = ['All', '1080p', '720p', '480p'];

export function DownloadPanel({
  type,
  tmdbId,
  imdbId,
  title,
  season,
  episode,
  onPlayDirectUrl,
}: DownloadPanelProps) {
  const [selectedQuality, setSelectedQuality] = useState<DownloadQuality>('All');
  const [signedStorageUrl, setSignedStorageUrl] = useState<string | null>(null);
  const [torrents, setTorrents] = useState<TorrentResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [torrentError, setTorrentError] = useState<string | null>(null);
  const [searchedOnce, setSearchedOnce] = useState(false);

  const [teraBoxUrl, setTeraBoxUrl] = useState('');
  const [resolvingTeraBox, setResolvingTeraBox] = useState(false);
  const [teraBoxError, setTeraBoxError] = useState<string | null>(null);
  const [teraBoxCandidates, setTeraBoxCandidates] = useState<ScrapeCandidate[]>([]);

  const [preparingId, setPreparingId] = useState<string | null>(null);
  const [preparedJob, setPreparedJob] = useState<PreparedTorrentJob | null>(null);
  const [prepareError, setPrepareError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void getSignedStorageDownloadUrl(type, tmdbId).then((url) => {
      if (active) setSignedStorageUrl(url);
    });
    return () => {
      active = false;
    };
  }, [type, tmdbId]);

  const handleTorrentSearch = async () => {
    setSearching(true);
    setTorrentError(null);
    setSearchedOnce(true);
    try {
      const results = await searchTorrentio({ type, tmdbId, imdbId, title, season, episode });
      setTorrents(results);
    } catch (err) {
      setTorrentError(err instanceof Error ? err.message : 'Torrentio search failed');
    } finally {
      setSearching(false);
    }
  };

  const handleQualityChip = (chip: DownloadQuality) => {
    setSelectedQuality(chip);
    if (!searchedOnce && !searching) {
      void handleTorrentSearch();
    }
  };

  const handleTeraBoxResolve = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = teraBoxUrl.trim();
    if (!trimmed) return;
    setResolvingTeraBox(true);
    setTeraBoxError(null);
    setTeraBoxCandidates([]);
    try {
      const result = await resolveTeraBoxLink(trimmed);
      setTeraBoxCandidates(result.candidates);
      if (result.candidates.length === 0) {
        setTeraBoxError('No playable or downloadable links found in that TeraBox share.');
      }
    } catch (err) {
      setTeraBoxError(err instanceof Error ? err.message : 'Failed to resolve TeraBox link');
    } finally {
      setResolvingTeraBox(false);
    }
  };

  const handlePrepare = async (
    id: string,
    payload: { magnet?: string; teraBoxUrl?: string; scrapeUrl?: string }
  ) => {
    setPreparingId(id);
    setPrepareError(null);
    try {
      const job = await prepareBackendStream(payload);
      setPreparedJob(job);
    } catch (err) {
      setPrepareError(err instanceof Error ? err.message : 'Failed to prepare backend stream');
    } finally {
      setPreparingId(null);
    }
  };

  const filteredTorrents = torrents.filter((item) =>
    matchesDownloadQuality(item.name, selectedQuality)
  );

  return (
    <section className="mt-8 rounded-2xl bg-white/[0.03] p-5 ring-1 ring-white/[0.08]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-mint-400">
            Download &amp; Scrape
          </p>
          <h2 className="mt-1 font-display text-lg font-semibold text-white">
            Torrentio, TeraBox &amp; Backend Streamer
          </h2>
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => void handleTorrentSearch()}
          disabled={searching}
        >
          {searching ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <RefreshCw className="h-4 w-4" />
          )}
          {searchedOnce ? 'Refresh Torrents' : 'Search Torrentio'}
        </Button>
      </div>

      {/* Quality chips (nf-watch-chip flow) */}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className="text-xs text-fog-500">Quality:</span>
        {QUALITY_CHIPS.map((chip) => (
          <button
            key={chip}
            type="button"
            onClick={() => handleQualityChip(chip)}
            className={cn(
              'nf-watch-chip rounded-full px-3 py-1 text-xs font-semibold transition',
              selectedQuality === chip
                ? 'bg-mint-500 text-ink-950'
                : 'bg-white/[0.06] text-fog-200 hover:bg-white/[0.12]'
            )}
          >
            {chip}
          </button>
        ))}
        {signedStorageUrl ? (
          <a
            href={signedStorageUrl}
            target="_blank"
            rel="noreferrer"
            className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-mint-500/15 px-3 py-1 text-xs font-semibold text-mint-300 ring-1 ring-mint-500/30 hover:bg-mint-500/25"
          >
            <Download className="h-3.5 w-3.5" />
            Signed Storage URL
          </a>
        ) : null}
      </div>

      {torrentError ? (
        <div className="mt-4 flex items-center justify-between gap-3 rounded-xl bg-rose-500/10 px-4 py-3 text-xs text-rose-300 ring-1 ring-rose-500/20">
          <span>{torrentError}</span>
          <Button variant="secondary" size="sm" onClick={() => void handleTorrentSearch()}>
            Retry
          </Button>
        </div>
      ) : null}

      {filteredTorrents.length > 0 ? (
        <div className="mt-4 space-y-2">
          {filteredTorrents.map((item) => (
            <div
              key={item.id}
              className="flex flex-col gap-2 rounded-xl bg-ink-950/60 p-3 ring-1 ring-white/[0.06] sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-fog-100">{item.name}</p>
                <p className="mt-0.5 text-xs text-fog-500">
                  Size: {item.size} · Seeders: {item.seeders}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <a
                  href={item.magnet}
                  className="inline-flex items-center gap-1 rounded-lg bg-white/[0.06] px-2.5 py-1.5 text-xs font-medium text-fog-200 hover:bg-white/[0.12]"
                >
                  <Magnet className="h-3.5 w-3.5" />
                  Magnet
                </a>
                <a
                  href={item.torrentUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg bg-white/[0.06] px-2.5 py-1.5 text-xs font-medium text-fog-200 hover:bg-white/[0.12]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  .torrent
                </a>
                <Button
                  variant="primary"
                  size="sm"
                  disabled={preparingId === item.id}
                  onClick={() => void handlePrepare(item.id, { magnet: item.magnet })}
                >
                  {preparingId === item.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Play className="h-3.5 w-3.5" />
                  )}
                  Stream
                </Button>
              </div>
            </div>
          ))}
        </div>
      ) : searchedOnce && !searching && !torrentError ? (
        <p className="mt-4 text-xs text-fog-500">
          {torrents.length > 0
            ? `No results match the ${selectedQuality} quality filter.`
            : 'No Torrentio index results returned for this title.'}
        </p>
      ) : null}

      <form onSubmit={(e) => void handleTeraBoxResolve(e)} className="mt-5 border-t border-white/[0.06] pt-5">
        <label htmlFor="terabox-url-input" className="block text-xs font-medium text-fog-300">
          TeraBox / Share Link Resolver
        </label>
        <div className="mt-2 flex flex-col gap-2 sm:flex-row">
          <input
            id="terabox-url-input"
            type="url"
            value={teraBoxUrl}
            onChange={(e) => setTeraBoxUrl(e.target.value)}
            placeholder="https://terabox.com/s/..."
            className="h-10 flex-1 rounded-xl bg-ink-950/70 px-3 text-sm text-fog-100 outline-none ring-1 ring-white/10 placeholder:text-fog-600 focus:ring-mint-500/50"
          />
          <Button type="submit" variant="secondary" size="sm" disabled={resolvingTeraBox}>
            {resolvingTeraBox ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Link2 className="h-4 w-4" />
            )}
            Resolve Link
          </Button>
        </div>
        {teraBoxError ? <p className="mt-2 text-xs text-rose-300">{teraBoxError}</p> : null}
        {teraBoxCandidates.length > 0 ? (
          <div className="mt-3 space-y-2">
            {teraBoxCandidates.map((cand, idx) => (
              <div
                key={`${cand.url}-${idx}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-ink-950/60 px-3 py-2 text-xs ring-1 ring-white/[0.06]"
              >
                <span className="truncate text-fog-200">
                  {cand.label} ({cand.kind})
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void handlePrepare(`scrape-${idx}`, { scrapeUrl: cand.url })}
                  >
                    Proxy Stream
                  </Button>
                  <a
                    href={cand.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg bg-white/[0.06] px-2.5 py-1.5 text-fog-200 hover:bg-white/[0.12]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Direct
                  </a>
                </div>
              </div>
            ))}
          </div>
        ) : null}
      </form>

      {prepareError ? <p className="mt-3 text-xs text-rose-300">{prepareError}</p> : null}

      {preparedJob ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-mint-500/10 p-3 text-xs ring-1 ring-mint-500/25">
          <div>
            <p className="font-semibold text-mint-300">Prepared: {preparedJob.fileName}</p>
            <p className="text-fog-400">Job {preparedJob.jobId}</p>
          </div>
          <div className="flex items-center gap-2">
            {onPlayDirectUrl ? (
              <Button
                variant="primary"
                size="sm"
                onClick={() => onPlayDirectUrl(preparedJob.streamUrl, preparedJob.fileName)}
              >
                <Play className="h-3.5 w-3.5" />
                Play in Player
              </Button>
            ) : null}
            <a
              href={preparedJob.downloadUrl}
              className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-3 py-1.5 font-semibold text-white hover:bg-white/20"
            >
              <Download className="h-3.5 w-3.5" />
              Save File
            </a>
          </div>
        </div>
      ) : null}
    </section>
  );
}
