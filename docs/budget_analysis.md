# AetherED — Comprehensive Budget Analysis & Operational Review

An in-depth evaluation of the pricing model, variable cost metrics, and technical/infrastructure factors for **AetherED** under commercial operations in India.

---

## 📊 Summary Cost Comparison

Below is a side-by-side comparison of your initial calculation and the recalculated realistic budget incorporating your decisions (Railway.app, GST collected from users, and Bunny.net storage expansion):

| Cost Item | Initial Calculation (per student) | Recalculated (per student) | Difference / Notes |
| :--- | :--- | :--- | :--- |
| **Emotion + Intent Detection** | ₹0.04 | **₹0.13** | Two parallel classification calls per turn (`detectEmotion` + `evaluateAnswerQuality`). |
| **Question Generation** | ₹0.69 | **₹1.88** | Input size grows to 3,500+ tokens by Q8 due to RAG chunks and chat history. |
| **Viva Scoring** | ₹0.47 | **₹0.73** | Input transcript has 16 turns (~3,300 tokens total). |
| **Groq Whisper Transcription** | ₹0.98 | **₹1.09** | Based on ~19.5 minutes of total audio per student. |
| **Video Delivery (CDN)** | ₹47.00 | **₹140.91** | **Bunny.net Asia/India CDN rate is $0.03/GB**, not $0.01/GB (US/EU rate). |
| **Payment Gateway Fee** | *Not considered* | **₹27.82** | Razorpay: 2.0% fee + 18% GST on the fee, charged on total collected amount (₹999 + 18% GST = ₹1,178.82). |
| **SMS OTP & Transactional Alerts** | *Not considered* | **₹3.00** | SMS OTP for logins & WhatsApp/SMS spaced review notifications. |
| **Total Variable Cost / Student** | **₹49.18** | **₹175.56** | Yields a **82.4% gross margin** on ₹999 collected (excluding tax). |

---

## 🔍 Critical Variables Explained

### 1. The Regional CDN Premium (India/Asia)
Bunny.net's pricing is extremely competitive, but its bandwidth rates vary by geographic region:
* **Europe & North America:** $0.01 per GB.
* **Asia & Oceania (including India):** **$0.03 per GB** (3x higher).
* **South America / South Africa:** $0.045 – $0.06 per GB.

Since you are pricing subscriptions in INR (₹999), your target students are in India. Delivery of 56.25 GB of video content to a student in India will cost **$1.6875 (~₹140.91)** instead of $0.5625 (~₹47).

* **Transcoding Storage Multiplier ($2.00):** Bunny Stream encodes videos into multiple resolutions (Adaptive Bitrate Streaming using HLS) to prevent buffering on low-bandwidth mobile connections. This expands your 135GB of source files into **~180–200GB** of stored files. Storing multiple qualities increases your fixed monthly video storage cost from $1.35 to **~$2.00–$3.00/month**.

---

### 2. Payment Gateway Fees & Taxes (GST)
Since you are collecting GST directly from users:
* You charge the user **₹999 + 18% GST = ₹1,178.82**.
* The payment gateway charges its fee on the **total amount processed** (including the tax).
* **Razorpay / Domestic Gateways:** 2.0% fee on ₹1,178.82 = `₹23.58`, plus 18% GST on that fee itself = `₹4.24`. Total gateway deduction is **₹27.82** per payment.
* Your net payout received is **₹1,151.00**. After remitting the user's ₹179.82 tax to the government, your net revenue is **₹971.18** (leaving a clean ~₹971 unit economics for course delivery).

---

### 3. Context Window Growth (LLM Inputs)
Your input token calculation assumes a static 800 tokens for Socratic question generation. However, the Viva system accumulates state linearly:
1. **System Prompt & Schema instructions:** ~350 tokens.
2. **Retrieved context chunks (RAG):** The system uses a `TOP_CHUNK_LIMIT` of 6 chunks (`queryRag.ts`). At ~200 tokens per chunk, this adds **~1,200 tokens** of context.
3. **Conversation History:** By Question 8, the student has had 14 previous message exchanges (main question, initial answer, Socratic probe, probe response). This history contains **~1,800–2,000 tokens**.
4. **Current Answer:** ~80 tokens.

* **Result:** Near the end of the Viva session, the input prompt reaches **3,500+ tokens**. The average input size across all 14 calls in a student's course lifecycle is **~2,530 tokens**, roughly 3x higher than the initial 800 token estimate.
* **Recalculated Llama 3.3 70B Question Gen Cost:** `14 calls * $0.001611 = $0.0225` = **~₹1.88** per student.

---

### 4. Dual Classifications per Turn
Looking at `app/api/viva/respond/route.ts`, each time a student submits a response, the system executes two distinct LLM classification calls in sequence:
1. `evaluateAnswerQuality`: Grades the answer's depth (wrong, surface, conceptual, principled).
2. `detectEmotion`: Classifies emotional state (confused, frustrated, curious, confident).

Both are distinct API calls to `llama-3.1-8b-instant`. While very cheap, they double the classification cost per student to **₹0.13**.

---

### 5. Transactional Communications (OTP & Spaced Repetition)
If you authenticate students using mobile numbers (popular in India) or send transactional alerts:
* **SMS OTPs:** Using Msg91 or Twilio costs ~₹0.12–₹0.18 per SMS. Signups, logins, password resets, and score receipts average ~15 messages per student/month = **~₹2.50**.
* **Transactional Emails:** Triggering password resets or spaced-repetition reminder notifications. Free tiers of Resend/SendGrid will suffice for beta, but a Pro plan is $15–$20/month once you scale.

---

## ⚡ Hosting & Uptime Architecture

### 🛡️ Railway.app ($7/month Hosting)
To completely bypass Vercel's strict **10-second serverless execution timeout**, you are deploying your Next.js application to **Railway.app**:
* **Uptime model:** Your app will run as a persistent, standard Node.js server inside a Docker container (just like running locally with `npm run start`).
* **Timeout bypass:** Because it is a persistent process rather than a serverless function, requests can take as long as needed to finish. API calls can run for 30+ seconds, preventing any 504 Gateway Timeout errors.
* **Connections:** It maintains database connection pools dynamically, reducing latency for Supabase transactions.

---

## 🗄️ Understanding Supabase Database Egress (Bandwidth)

**Egress** refers to **outgoing data transfer** (data leaving Supabase's cloud servers to go to your Next.js server on Railway or to the student's browser). 

The Supabase Free plan has a limit of **2 GB of monthly egress**. Here is how it impacts AetherED:

### 1. Database Queries (Text & JSON)
Each time Railway queries Supabase for student history, profiles, or scores, data is sent over the network. 
* A complete Viva session transcript with all scores uses less than **4 KB** of data.
* A single student doing the entire course will generate less than **1 MB** of database egress.
* **100 students will consume ~100 MB of egress**, which is only **5%** of the 2 GB free limit.
* **Status: Completely Safe.** You will not hit the limit on database records.

### 2. Database Storage (Binary Files)
If you start uploading files to Supabase Storage (like large course PDF books or student audio WebM recordings) and downloading them:
* 100 students downloading a 20 MB course PDF = **2 GB of egress**.
* **Status: Potential Risk.** Do not store large binary files in Supabase Storage. Continue sending video through Bunny.net and transcribing WebM audio on the fly directly to Groq Whisper.

---

## 🚀 Optimization Strategies to Save Costs

* **Limit Video Quality by Default:** Configure the Bunny Stream player to default to 480p or 720p. Most students watching on mobile screens will not notice the difference, and it will cut your regional CDN bandwidth cost (₹140.91/student) in half.
* **Parallelize Response Calls:** Even on Railway, executing API requests sequentially makes the app feel slow to the student. We recommend parallelizing the classification and RAG calls in `/api/viva/respond` using `Promise.all` to drop latency from 6s down to ~3s.
* **LLM Consolidation:** You could modify your classification system to combine the emotion detection and answer quality assessment into a single Llama 3.1 8B call, returning a unified JSON payload. This reduces LLM classification roundtrips from 26 down to 13, saving both execution time and API keys tokens.
