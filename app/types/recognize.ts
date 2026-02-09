export interface RecognizeCandidate {
  title: string;
  artist: string;
  album?: string;
  youtube_url?: string;
  spotify_url?: string;
  score?: string | number;
}

export interface RecognizeSuccess {
  success: true;
  found: boolean;
  title?: string;
  artist?: string;
  album?: string;
  youtube_url?: string;
  spotify_url?: string;
  candidates?: RecognizeCandidate[];
  message?: string;
}

export interface RecognizeError {
  success: false;
  error?: string;
  code?: number;
  message?: string;
}

export type RecognizeResponse = RecognizeSuccess | RecognizeError;
