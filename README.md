# LOSTANDFOUNDAI — TRACE AI

**Find what matters. Recover with confidence.**

TRACE AI is a privacy-first AI Lost & Found intelligence platform built for the **PromptWars × NIAT — The Lost & Found Detective** challenge. It pairs **Google Gemini Vision** object recognition and visual search with explainable multi-factor matching, server-side secret ownership verification, PostgreSQL Row-Level Security (RLS), and safe verified handoff coordination.

---

## Architecture Overview

- **Frontend (`src/`):** React 19, TypeScript, Vite, Tailwind CSS v4, React Router v7, Framer Motion (`Manrope` + `Inter`). Features a dramatic Midnight Navy (`#111329`) + Electric Violet (`#8065FF`) + Bright Aqua (`#27DCC0`) design system with light mode default, persistent dark mode toggle, interactive AI Vision Lab workstation, and split guided 7-step reporting studios.
- **Backend API (`server/`):** Express + TypeScript HTTP API featuring Helmet security headers, strict Zod schema validation, magic-byte file signature checks (`JPEG`, `PNG`, `WebP`), rate limiting, CORS origin protection, and single-container Cloud Run static asset serving.
- **Database, Auth & Private Storage (`supabase/migrations/`):** PostgreSQL schema (15 tables), strict Row-Level Security policies, concurrency-safe `bootstrap_admin()`, Realtime notifications/messaging, and private `item-images` bucket (`public = FALSE`) accessed solely via short-lived server-generated signed URLs after application-level authorization checks.
- **Google Gemini Vision (`server/services/visionService.ts`):** Server-side image analysis (`POST /api/vision/analyze`) extracting object category, colors, visual characteristics, bounding boxes (`0–1000` normalized scale), and public descriptions without ever guessing missing brands or exposing API keys to the browser. Visual discovery (`POST /api/vision/visual-search`) searches public active reports while preserving private attribute and found-image isolation.

---

## Privacy & Security Model

1. **Private Ownership Attributes:** Verification questions and `expected_answer` strings are stored separately in `private_item_attributes`, protected by RLS, and evaluated strictly server-side (`server/services/verificationService.ts`) with attempt lockouts and admin escalation.
2. **Private Found-Item Photos:** Found-item photographs are stored in a private Supabase Storage bucket and never returned to non-owners before ownership verification is approved.
3. **Server-Side AI & Secrets:** `GEMINI_API_KEY` and `SUPABASE_SERVICE_ROLE_KEY` never leave the backend or enter the compiled frontend bundle (`dist/`).

---

## Local Setup

1. Clone this repository and install dependencies:
   ```bash
   git clone https://github.com/aparnajakka27-sudo/LOSTANDFOUNDAI.git
   cd LOSTANDFOUNDAI
   npm install
   ```
2. Configure environment variables:
   ```bash
   cp .env.example .env
   ```
   Fill in `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, and `GEMINI_MODEL=gemini-3.5-flash-lite`.
3. Apply Supabase SQL migrations in order in your Supabase SQL Editor or CLI:
   - `supabase/migrations/0001_initial_schema.sql` (or `0001_ready_to_run.sql`)
   - `supabase/migrations/0002_rls_policies.sql`
   - `supabase/migrations/0003_storage_and_realtime.sql`
4. Start the full-stack development server (Express API on `:8080` + Vite on `:5173`):
   ```bash
   npm run dev
   ```

---

## Testing & Verification

```bash
npm run typecheck   # TypeScript checks for client & server
npm test            # Vitest suite (auth lifecycle, security, matching, verification, UI)
npm run build       # Production Vite client bundle + compiled Express server
```

---

## Google Cloud Run Deployment

Build the production container and deploy to **Google Cloud Run** (single container serving both API `/api/*` and built React SPA on `PORT=8080`):

```bash
gcloud builds submit --tag gcr.io/YOUR_PROJECT_ID/trace-ai \
  --build-arg VITE_SUPABASE_URL=https://YOUR_REF.supabase.co \
  --build-arg VITE_SUPABASE_ANON_KEY=YOUR_ANON_KEY

gcloud run deploy trace-ai \
  --image gcr.io/YOUR_PROJECT_ID/trace-ai \
  --platform managed \
  --region us-central1 \
  --allow-unauthenticated \
  --port 8080 \
  --set-env-vars NODE_ENV=production,SUPABASE_URL=https://YOUR_REF.supabase.co,SUPABASE_ANON_KEY=YOUR_ANON_KEY,SUPABASE_STORAGE_BUCKET=item-images,GEMINI_MODEL=gemini-3.5-flash-lite \
  --set-secrets SUPABASE_SERVICE_ROLE_KEY=trace-ai-supabase-service-role:latest,GEMINI_API_KEY=trace-ai-gemini-key:latest
```

Health check endpoint: `GET /api/health`
