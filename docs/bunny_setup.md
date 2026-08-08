# Bunny.net Video Setup — Upload & Playback

This guide gets real lesson videos playing on the learn pages. The app already
works without it (it shows a placeholder + a "Simulate 80% watched" button);
this turns on real streaming and real watch-progress tracking.

## How it fits together

```
content/video/video_map.json   concept_id → Bunny video GUID (you paste these)
lib/video/bunnyStream.ts        signs the iframe embed URL (token auth)
/api/video/signed-url           returns the embed URL to the player
ConceptVideoPlayer.tsx          Bunny iframe + tracks watch % → 80% unlocks viva
```

If a concept has no GUID yet, the player automatically falls back to the
placeholder, so partial rollout is fine.

## Step 1 — Create a Stream library

1. Log in to the Bunny.net dashboard → **Stream** → **Add Video Library**.
2. Name it (e.g. `AetherED`), pick a region, create it.
3. Open the library → **API** tab. Copy:
   - **Library ID** (a number)
   - **API Key** (the library's access key)
4. Open the library → **Embed / Security** settings. Copy the
   **Token Authentication Key** and turn **Token Authentication ON** (recommended —
   this makes embed URLs signed and time-limited).

## Step 2 — Add env vars

Add these to `.env.local` (never commit real keys):

```bash
BUNNY_STREAM_LIBRARY_ID=123456
BUNNY_STREAM_API_KEY=your-library-api-key
BUNNY_STREAM_TOKEN_KEY=your-token-authentication-key   # optional but recommended
BUNNY_STREAM_CDN_HOSTNAME=vz-xxxxxxxx.b-cdn.net         # optional (used for thumbnails)
```

- Without `BUNNY_STREAM_TOKEN_KEY`, embed URLs are unsigned — only use that if the
  library is set to public.
- Restart `npm run dev` after editing env vars.

## Step 3 — Upload the videos

Two options.

**A) One command per video (recommended):**

```bash
npm run upload:video -- <conceptId> <path/to/file.mp4> "Optional Title"
# example:
npm run upload:video -- m2_regression ./videos/2_3.mp4 "Regression & Classification"
```

This uploads the file, prints the GUID, and writes it into
`content/video/video_map.json` automatically. Bunny transcodes in the
background; playback is ready in a minute or two.

**B) Upload in the Bunny dashboard**, then copy each video's GUID and paste it
into `content/video/video_map.json` under the matching `concept_id`:

```json
{
  "videos": {
    "m2_regression": "a1b2c3d4-....-guid",
    "m2_ensembles": ""
  }
}
```

The concept IDs are the keys already listed in that file (all 18 across Module 1
and Module 2). You can fill them in as you upload — empties keep the placeholder.

## Step 4 — Test loading

1. `npm run dev`, sign in.
2. Open a learn page, e.g. `/learn/m2_regression`.
3. The Bunny player should load and play. As you watch past 80% (or click
   **Mark as watched**), the viva unlocks automatically.

## Notes

- **Watch tracking:** progress comes from the Bunny iframe via the player.js
  protocol. If your library/player build doesn't emit those events, the
  **Mark as watched** button is always available as a reliable fallback.
- **Module vivas** (e.g. `/viva/module_2_viva`) are cumulative and are NOT gated
  on any single video — they run regardless of upload state.
- **Variants:** `video_map.json` also accepts a per-variant object if you ever
  record analogy-first vs. math-first cuts:
  `"m2_regression": { "analogy_first": "guid1", "math_first": "guid2" }`.
- **Managing videos in code:** `lib/video/bunnyStream.ts` also exposes
  `getVideoMetadata`, `deleteVideo`, and `uploadVideo` against the Bunny Stream API.
