// MOCK IMPLEMENTATION - Replace with real Bunny.net integration
// when videos are ready. See docs/video_security.md for setup guide.

/**
 * Generate a signed URL for secure video playback.
 *
 * MOCK: Returns a fake URL with token and expiry params.
 * REAL: Will use BUNNY_TOKEN_KEY to compute an MD5 token
 *       bound to the viewer's IP address.
 *
 * @param videoId - The video/concept identifier
 * @param userIp  - The viewer's IP address (for token binding)
 */
export async function generateSignedUrl(
  videoId: string,
  userIp: string
): Promise<{ url: string; expiresAt: number }> {
  const expiresAt = Math.floor(Date.now() / 1000) + 14400;

  const url =
    "https://mock-cdn.example.com/" +
    videoId +
    "/playlist.m3u8?token=mock_token_123&expires=" +
    expiresAt;

  console.log("MOCK: Generated signed URL for video: " + videoId);

  return { url, expiresAt };
}

/**
 * Fetch metadata for a single video.
 *
 * MOCK: Returns hardcoded metadata.
 * REAL: Will call Bunny.net Stream API GET /library/{libraryId}/videos/{videoId}
 *
 * @param videoId
 */
export async function getVideoMetadata(
  videoId: string
): Promise<{
  videoId: string;
  title: string;
  duration: number;
  thumbnailUrl: string;
  status: string;
}> {
  return {
    videoId: videoId,
    title: "Mock Video - " + videoId,
    duration: 1500,
    thumbnailUrl: "https://via.placeholder.com/1280x720?text=" + videoId,
    status: "ready",
  };
}

/**
 * Upload a video file to the streaming provider.
 *
 * MOCK: Returns a fake upload confirmation.
 * REAL: Will call Bunny.net Stream API POST /library/{libraryId}/videos
 *       then PUT the file to the returned upload URL.
 *
 * @param filePath     - Local path to the video file
 * @param title        - Display title for the video
 * @param collectionId - Optional collection/folder grouping
 */
export async function uploadVideo(
  filePath: string,
  title: string,
  collectionId: string
): Promise<{ videoId: string; title: string; status: string }> {
  console.log("MOCK: Upload simulated for: " + title);

  return {
    videoId: "mock_" + Date.now(),
    title: title,
    status: "uploaded",
  };
}

/**
 * Delete a video from the streaming provider.
 *
 * MOCK: Returns a fake deletion confirmation.
 * REAL: Will call Bunny.net Stream API DELETE /library/{libraryId}/videos/{videoId}
 *
 * @param videoId
 */
export async function deleteVideo(
  videoId: string
): Promise<{ success: boolean; videoId: string }> {
  console.log("MOCK: Delete simulated for: " + videoId);

  return { success: true, videoId: videoId };
}
