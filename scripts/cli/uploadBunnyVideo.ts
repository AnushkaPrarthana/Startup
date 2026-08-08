/**
 * uploadBunnyVideo.ts
 * -------------------
 * Upload a local video file to Bunny Stream and record its GUID against a
 * concept, so the learn page can play it.
 *
 * Usage (env loaded from .env.local):
 *   npm run upload:video -- <conceptId> <path/to/video.mp4> ["Optional Title"]
 *
 * Example:
 *   npm run upload:video -- m2_regression ./videos/2_3.mp4 "Regression & Classification"
 *
 * On success it prints the GUID and writes it into content/video/video_map.json
 * so no manual editing is needed.
 */

import { readFile, writeFile } from 'fs/promises';
import path from 'path';
import { uploadVideo } from '../../server/integrations/bunny.client';

async function main() {
  const [conceptId, filePath, ...titleParts] = process.argv.slice(2);

  if (!conceptId || !filePath) {
    console.error(
      'Usage: npm run upload:video -- <conceptId> <path/to/video.mp4> ["Optional Title"]'
    );
    process.exit(1);
  }

  const title = titleParts.join(' ') || conceptId;

  console.log(`Reading ${filePath} ...`);
  const bytes = await readFile(path.resolve(filePath));

  console.log(`Uploading "${title}" to Bunny Stream (${bytes.length} bytes) ...`);
  const result = await uploadVideo(bytes, title);
  console.log(`\n✓ Uploaded. GUID: ${result.videoId}`);
  console.log('  Bunny will transcode it — playback is ready in a minute or two.');

  // Patch content/video/video_map.json so the concept now resolves to this GUID.
  const mapPath = path.resolve(process.cwd(), 'content/video/video_map.json');
  try {
    const raw = await readFile(mapPath, 'utf-8');
    const map = JSON.parse(raw);
    map.videos = map.videos ?? {};
    map.videos[conceptId] = result.videoId;
    await writeFile(mapPath, JSON.stringify(map, null, 2) + '\n', 'utf-8');
    console.log(`✓ Wrote GUID into content/video/video_map.json under "${conceptId}".`);
  } catch (err) {
    console.warn(
      `Could not auto-update video_map.json — paste the GUID manually under "${conceptId}".`,
      err
    );
  }
}

main().catch((err) => {
  console.error('\nUpload failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
