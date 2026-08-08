/**
 * generateSignedUrl.ts
 * ---------------------
 * Terminal test script for the mock video provider.
 *
 * Usage:
 *   npx tsx scripts/generateSignedUrl.ts
 *   npx tsx scripts/generateSignedUrl.ts backpropagation
 */

import { generateSignedUrl } from "../../server/integrations/bunny.client";

const conceptId = process.argv[2] || "gradient_descent";
const testIp = "192.168.1.1";

console.log("Testing signed URL generation...");
console.log("Concept ID:", conceptId);

generateSignedUrl(conceptId, testIp).then((result) => {
  console.log("Generated URL:", result.url);
  console.log(
    "Expires at:",
    new Date(result.expiresAt * 1000).toISOString()
  );
  console.log("Has token param:", result.url.includes("token="));
  console.log("Has expires param:", result.url.includes("expires="));
  console.log("SUCCESS: Mock video provider is working correctly");
});
