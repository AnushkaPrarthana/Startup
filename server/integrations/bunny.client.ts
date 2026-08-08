/**
 * bunnyStream.ts
 * --------------
 * Bunny.net Stream integration (server-only — reads secret env vars).
 *
 * It is REAL when the required env vars + a video GUID are configured, and
 * gracefully falls back to a MOCK so the app still runs in development before
 * any video is uploaded.
 *
 * Required env (see docs/bunny_setup.md):
 *   BUNNY_STREAM_LIBRARY_ID   – numeric Stream library id
 *   BUNNY_STREAM_API_KEY      – library API key (upload / metadata / delete)
 *   BUNNY_STREAM_TOKEN_KEY    – (optional) embed token-authentication key.
 *                               If set, embed URLs are signed + time-limited.
 *
 * Playback uses Bunny's iframe embed player (adaptive HLS, thumbnails, resume)
 * so we don't have to ship an HLS player. When token auth is enabled on the
 * library, the embed URL is signed:
 *   token   = sha256_hex(TOKEN_KEY + videoGuid + expires)
 *   url     = https://iframe.mediadelivery.net/embed/{lib}/{guid}?token={token}&expires={expires}
 */

import { createHash } from 'crypto';
import { getBunnyVideoId } from '@/server/services/video/video-map.service';

const EMBED_BASE = 'https://iframe.mediadelivery.net/embed';
const API_BASE = 'https://video.bunnycdn.com/library';
const TOKEN_TTL_SECONDS = 4 * 60 * 60; // 4 hours

// Env accessor that accepts the project's BUNNY_* names (canonical, matches
// docs/video_security.md) and the BUNNY_STREAM_* aliases as a fallback.
function env(...names: string[]): string | undefined {
  for (const n of names) {
    const v = process.env[n]?.trim();
    if (v) return v;
  }
  return undefined;
}

export interface SignedUrlResult {
  /** iframe src to play the video (signed when token auth is enabled). */
  url: string;
  /** Unix seconds when a signed URL expires (0 for mock / unsigned). */
  expiresAt: number;
  /** 'bunny' when a real GUID is configured, 'mock' otherwise. */
  provider: 'bunny' | 'mock';
  /** True when returning the placeholder (no real video yet). */
  isMock: boolean;
}

function getLibraryId(): string | null {
  return env('BUNNY_LIBRARY_ID', 'BUNNY_STREAM_LIBRARY_ID') ?? null;
}

/**
 * Generate the iframe embed URL for a concept's video.
 *
 * Real when a library id + a mapped GUID exist; signed when a token key is set.
 * Falls back to a clearly-marked mock URL otherwise so the UI can show its
 * placeholder + "simulate" controls in development.
 *
 * @param conceptId - concept whose video to play
 * @param _userIp   - viewer IP (reserved for future CDN token binding)
 * @param variant   - optional lesson variant ('analogy_first' | 'math_first')
 */
export async function generateSignedUrl(
  conceptId: string,
  _userIp: string,
  variant?: string | null
): Promise<SignedUrlResult> {
  const libraryId = getLibraryId();
  const videoGuid = getBunnyVideoId(conceptId, variant);

  // Not configured yet → mock so development keeps working.
  if (!libraryId || !videoGuid) {
    const expiresAt = Math.floor(Date.now() / 1000) + TOKEN_TTL_SECONDS;
    return {
      url: `https://mock-cdn.example.com/${conceptId}/playlist.m3u8?token=mock_token_123&expires=${expiresAt}`,
      expiresAt,
      provider: 'mock',
      isMock: true,
    };
  }

  const tokenKey = env('BUNNY_TOKEN_KEY', 'BUNNY_STREAM_TOKEN_KEY');

  // No token auth configured → return a plain embed URL (works if the library
  // is public). autoplay off; let the learner press play.
  if (!tokenKey) {
    return {
      url: `${EMBED_BASE}/${libraryId}/${videoGuid}?autoplay=false&preload=true`,
      expiresAt: 0,
      provider: 'bunny',
      isMock: false,
    };
  }

  // Token auth: token = sha256_hex(tokenKey + videoGuid + expires)
  const expires = Math.floor(Date.now() / 1000) + TOKEN_TTL_SECONDS;
  const token = createHash('sha256')
    .update(tokenKey + videoGuid + expires)
    .digest('hex');

  return {
    url: `${EMBED_BASE}/${libraryId}/${videoGuid}?token=${token}&expires=${expires}&autoplay=false&preload=true`,
    expiresAt: expires,
    provider: 'bunny',
    isMock: false,
  };
}

// ─── Management API (used by scripts / admin, not the learner path) ──────────

function apiHeaders(): Record<string, string> {
  const key = env('BUNNY_API_KEY', 'BUNNY_STREAM_API_KEY');
  if (!key) throw new Error('BUNNY_API_KEY (or BUNNY_STREAM_API_KEY) is not set');
  return { AccessKey: key, accept: 'application/json' };
}

export interface BunnyVideoMetadata {
  videoId: string;
  title: string;
  duration: number;
  thumbnailUrl: string;
  status: string;
}

/** Bunny video status codes → readable labels. */
const STATUS_LABELS: Record<number, string> = {
  0: 'created',
  1: 'uploaded',
  2: 'processing',
  3: 'transcoding',
  4: 'ready',
  5: 'error',
  6: 'upload-failed',
};

/** Fetch metadata for one video from the Bunny Stream API. */
export async function getVideoMetadata(
  videoId: string
): Promise<BunnyVideoMetadata> {
  const libraryId = getLibraryId();
  if (!libraryId) {
    // Mock fallback for local dev.
    return {
      videoId,
      title: `Mock Video - ${videoId}`,
      duration: 1500,
      thumbnailUrl: `https://via.placeholder.com/1280x720?text=${videoId}`,
      status: 'ready',
    };
  }

  const res = await fetch(`${API_BASE}/${libraryId}/videos/${videoId}`, {
    headers: apiHeaders(),
  });
  if (!res.ok) {
    throw new Error(`Bunny getVideoMetadata failed: ${res.status} ${await res.text()}`);
  }
  const v = await res.json();

  return {
    videoId: v.guid,
    title: v.title ?? '',
    duration: v.length ?? 0,
    thumbnailUrl: v.thumbnailFileName
      ? `${(env('BUNNY_PULL_ZONE_URL', 'BUNNY_STREAM_CDN_HOSTNAME') ?? '').replace(/^https?:\/\//, '').replace(/\/$/, '')}/${v.guid}/${v.thumbnailFileName}`.replace(/^/, 'https://')
      : '',
    status: STATUS_LABELS[v.status] ?? String(v.status),
  };
}

/**
 * Create a video entry then upload the local file's bytes to Bunny Stream.
 * Returns the new video GUID (paste it into content/video/video_map.json).
 *
 * @param fileBytes    - the raw video file contents
 * @param title        - display title
 * @param collectionId - optional collection/folder id
 */
export async function uploadVideo(
  fileBytes: Uint8Array | Buffer,
  title: string,
  collectionId?: string
): Promise<{ videoId: string; title: string; status: string }> {
  const libraryId = getLibraryId();
  if (!libraryId) throw new Error('BUNNY_STREAM_LIBRARY_ID is not set');

  // 1. Create the video object.
  const createRes = await fetch(`${API_BASE}/${libraryId}/videos`, {
    method: 'POST',
    headers: { ...apiHeaders(), 'content-type': 'application/json' },
    body: JSON.stringify(collectionId ? { title, collectionId } : { title }),
  });
  if (!createRes.ok) {
    throw new Error(`Bunny create video failed: ${createRes.status} ${await createRes.text()}`);
  }
  const created = await createRes.json();
  const guid: string = created.guid;

  // 2. Upload the file bytes.
  const uploadRes = await fetch(`${API_BASE}/${libraryId}/videos/${guid}`, {
    method: 'PUT',
    headers: { ...apiHeaders(), 'content-type': 'application/octet-stream' },
    body: fileBytes as any,
  });
  if (!uploadRes.ok) {
    throw new Error(`Bunny upload failed: ${uploadRes.status} ${await uploadRes.text()}`);
  }

  return { videoId: guid, title, status: 'uploaded' };
}

/** Delete a video from the Bunny Stream library. */
export async function deleteVideo(
  videoId: string
): Promise<{ success: boolean; videoId: string }> {
  const libraryId = getLibraryId();
  if (!libraryId) throw new Error('BUNNY_STREAM_LIBRARY_ID is not set');

  const res = await fetch(`${API_BASE}/${libraryId}/videos/${videoId}`, {
    method: 'DELETE',
    headers: apiHeaders(),
  });
  if (!res.ok) {
    throw new Error(`Bunny delete failed: ${res.status} ${await res.text()}`);
  }
  return { success: true, videoId };
}
