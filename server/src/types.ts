export type MediaType = 'movie' | 'tv';
export type SourceKind = 'hls' | 'mp4';

export interface PlaybackSubtitle {
  language: string;
  label: string;
  file: string;
}

export interface PlaybackSourceConfig {
  type: MediaType;
  id: number;
  season?: number;
  episode?: number;
  label: string;
  hlsUrl?: string;
  mp4Url?: string;
  subtitles?: PlaybackSubtitle[];
}

export interface SignedPayload {
  v: 1;
  src: string;
  exp: number;
  nbf: number;
  typ: SourceKind;
}

export interface ApiConfig {
  nodeEnv: 'development' | 'test' | 'production';
  apiPort: number;
  publicApiUrl: string;
  siteOrigin: string;
  signingSecret: string;
  tokenTtlSeconds: number;
  playbackSourcesFile: string;
  subtitleDir: string;
  supabaseUrl: string;
  supabaseServiceRoleKey: string;
  openSubtitlesApiKey: string;
}
