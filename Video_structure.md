I do not have any videos yet. I want to create placeholder/mock 
implementations of the video-related files so I can build and test 
the rest of the platform without real videos.

Do NOT touch any file outside the ones listed below.

FILES TO CREATE OR MODIFY:

1. lib/video/bunnyStream.js
   Create this file with mock implementations of all functions.
   Every function should work without any real API keys or videos.
   
   Implement these functions with mock behavior:

   a) generateSignedUrl(videoId, userIp)
      - Do NOT call any external API
      - Return a mock signed URL in this format:
        { 
          url: "https://mock-cdn.example.com/" + videoId + "/playlist.m3u8?token=mock_token_123&expires=" + (Math.floor(Date.now()/1000) + 14400),
          expiresAt: Math.floor(Date.now()/1000) + 14400
        }
      - Add a console.log: "MOCK: Generated signed URL for video: " + videoId
   
   b) getVideoMetadata(videoId)
      - Return mock metadata:
        {
          videoId: videoId,
          title: "Mock Video - " + videoId,
          duration: 1500,
          thumbnailUrl: "https://via.placeholder.com/1280x720?text=" + videoId,
          status: "ready"
        }
   
   c) uploadVideo(filePath, title, collectionId)
      - Return mock upload response:
        {
          videoId: "mock_" + Date.now(),
          title: title,
          status: "uploaded"
        }
      - Add console.log: "MOCK: Upload simulated for: " + title
   
   d) deleteVideo(videoId)
      - Return { success: true, videoId: videoId }
      - Add console.log: "MOCK: Delete simulated for: " + videoId
   
   Add this comment at the top of the file:
   // MOCK IMPLEMENTATION - Replace with real Bunny.net integration
   // when videos are ready. See docs/video_security.md for setup guide.

2. lib/video/checkpointManager.js
   Create this file with this exact logic:
   
   - Function: recordCheckpoint(userId, conceptId, percentageWatched)
     - Saves to Supabase table "video_checkpoints":
       { user_id: userId, concept_id: conceptId, percentage_watched: percentageWatched, watched_at: new Date() }
     - Returns { success: true }
   
   - Function: checkIfVivaUnlocked(userId, conceptId)  
     - Queries Supabase: select from video_checkpoints where 
       user_id = userId AND concept_id = conceptId AND percentage_watched >= 80
     - Returns true if any record found, false otherwise
     - This is the REAL function — it uses actual Supabase, not mock
   
   - Function: getWatchProgress(userId, conceptId)
     - Queries Supabase for highest percentage_watched for this user+concept
     - Returns the percentage as a number, or 0 if never watched

3. app/api/video/signed-url/route.js
   Create this file with this exact logic:
   
   import { createRouteHandlerClient } from '@supabase/auth-helpers-nextjs'
   import { cookies } from 'next/headers'
   import { generateSignedUrl } from '@/lib/video/bunnyStream'
   
   export async function GET(request) {
     try {
       // 1. Get conceptId from query params
       const { searchParams } = new URL(request.url)
       const conceptId = searchParams.get('conceptId')
       
       if (!conceptId) {
         return Response.json({ error: 'conceptId is required' }, { status: 400 })
       }
       
       // 2. Check authentication
       const supabase = createRouteHandlerClient({ cookies })
       const { data: { session } } = await supabase.auth.getSession()
       
       if (!session) {
         return Response.json({ error: 'Unauthorized' }, { status: 401 })
       }
       
       // 3. Get user IP
       const userIp = request.headers.get('x-forwarded-for') || '0.0.0.0'
       
       // 4. Generate signed URL (mock for now)
       const result = await generateSignedUrl(conceptId, userIp)
       
       return Response.json(result)
       
     } catch (error) {
       console.error('signed-url error:', error)
       return Response.json({ error: 'Internal server error' }, { status: 500 })
     }
   }

4. app/api/video/checkpoint/route.js
   Create this file with this exact logic:
   
   import { createRouteHandlerClient } from '@supabase/auth-helpers-nextjs'
   import { cookies } from 'next/headers'
   import { recordCheckpoint, checkIfVivaUnlocked } from '@/lib/video/checkpointManager'
   
   export async function POST(request) {
     try {
       // 1. Parse body
       const { conceptId, percentageWatched } = await request.json()
       
       if (!conceptId || percentageWatched === undefined) {
         return Response.json({ error: 'conceptId and percentageWatched required' }, { status: 400 })
       }
       
       // 2. Check authentication  
       const supabase = createRouteHandlerClient({ cookies })
       const { data: { session } } = await supabase.auth.getSession()
       
       if (!session) {
         return Response.json({ error: 'Unauthorized' }, { status: 401 })
       }
       
       const userId = session.user.id
       
       // 3. Record the checkpoint
       await recordCheckpoint(userId, conceptId, percentageWatched)
       
       // 4. Check if Viva is now unlocked (>= 80% watched)
       const vivaUnlocked = await checkIfVivaUnlocked(userId, conceptId)
       
       return Response.json({ 
         success: true, 
         vivaUnlocked: vivaUnlocked,
         percentageWatched: percentageWatched
       })
       
     } catch (error) {
       console.error('checkpoint error:', error)
       return Response.json({ error: 'Internal server error' }, { status: 500 })
     }
   }

5. components/video/ConceptVideoPlayer.js
   Create this file as a React component with this exact behavior:
   
   - Props: conceptId, onCheckpointReached (callback function)
   - On mount: fetch signed URL from /api/video/signed-url?conceptId=[conceptId]
   - Show a loading state while fetching
   - Since we have no real video yet, show a PLACEHOLDER instead of a 
     real video player:
     - A grey rectangle with aspect ratio 16:9
     - Centered text: "Video Player - [conceptId]"
     - Subtext: "Real video will load here when available"
     - A progress bar that the developer can manually drag for testing
     - A button "Simulate 80% watched" that:
       - Calls POST /api/video/checkpoint with { conceptId, percentageWatched: 80 }
       - When response returns vivaUnlocked: true, calls onCheckpointReached()
   - Style with Tailwind CSS
   - Add a comment: // Replace placeholder with Video.js player when videos are ready

6. components/video/CheckpointGate.js
   Create this file as a React component:
   
   - Props: conceptId, children (the content to show after unlock), 
     initiallyUnlocked (boolean, default false)
   - State: isUnlocked (starts as initiallyUnlocked value)
   - On mount: check /api/video/checkpoint GET endpoint to see if 
     already unlocked for this concept (add a GET handler to checkpoint 
     route that checks checkIfVivaUnlocked)
   - If locked: show grey overlay with lock icon and text 
     "Complete the video to unlock your Viva"
   - If unlocked: render children normally
   - Export a function unlockGate() that sets isUnlocked to true
   - Style with Tailwind CSS

7. scripts/generateSignedUrl.js
   Create a test script:
   
   const { generateSignedUrl } = require('../lib/video/bunnyStream')
   
   const conceptId = process.argv[2] || 'gradient_descent'
   const testIp = '192.168.1.1'
   
   console.log('Testing signed URL generation...')
   console.log('Concept ID:', conceptId)
   
   generateSignedUrl(conceptId, testIp).then(result => {
     console.log('Generated URL:', result.url)
     console.log('Expires at:', new Date(result.expiresAt * 1000).toISOString())
     console.log('Has token param:', result.url.includes('token='))
     console.log('Has expires param:', result.url.includes('expires='))
     console.log('SUCCESS: Mock video provider is working correctly')
   })

8. docs/video_security.md
   Create this documentation file with these exact sections:
   
   # Video Security Architecture
   
   ## Current Status
   MOCK IMPLEMENTATION ACTIVE. Real Bunny.net integration pending video content.
   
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

DO NOT change any other files.
After completing, show me a list of all 8 files created/modified.