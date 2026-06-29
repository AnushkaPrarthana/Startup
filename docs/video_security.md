# Video Security Architecture

## Current Status

MOCK IMPLEMENTATION ACTIVE. Real Bunny.net integration pending video content.

All functions in `lib/video/bunnyStream.js` return fake data so the
rest of the platform (checkpoint tracking, viva unlock, API routes,
UI components) can be developed and tested independently.

## When Videos Are Ready - Setup Steps

1. Create Bunny.net account at bunny.net
2. Create a Video Library under Stream section
3. Create a Pull Zone linked to the library
4. Enable Token Authentication in Pull Zone > Security tab
5. Copy Token Authentication Key to .env.local as BUNNY_TOKEN_KEY
6. Copy API Access Key to .env.local as BUNNY_API_KEY
7. Copy Pull Zone URL to .env.local as BUNNY_PULL_ZONE_URL
8. Copy Library ID to .env.local as BUNNY_LIBRARY_ID
9. Replace mock functions in lib/video/bunnyStream.js with real implementation
10. Test with scripts/generateSignedUrl.js

## Signed URL Formula (for real implementation)

- Token = MD5(BUNNY_TOKEN_KEY + "/" + videoId + "/playlist.m3u8" + expires + userIp)
- Final URL = BUNNY_PULL_ZONE_URL/videoId/playlist.m3u8?token=TOKEN&expires=EXPIRES
- Expiry = current unix timestamp + 14400 (4 hours)

## Security Layers

1. Authentication check (Supabase session required)
2. Signed URL with 4-hour expiry
3. IP binding (token tied to user's IP)
4. Domain restriction (configured in Bunny dashboard)
5. Phase 2: Dynamic watermarking with student name overlay

## Checkpoint System

- Video progress tracked in Supabase video_checkpoints table
- Viva unlocks when percentage_watched >= 80
- Checkpoints stored permanently per user per concept
