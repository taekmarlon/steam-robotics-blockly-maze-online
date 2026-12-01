# STEAM Robotics & Coding Arena — Online Vercel Edition

Online, cloud-ready **20-Level Blockly Robotics Maze Multiplayer Tournament Platform** built for seamless deployment on **Vercel** (as well as any Node.js cloud host).

## Key Features
- **3 Grade Competition Divisions (60 Verified Robotics Levels):**
  - **Grade 1–2:** Spark Bots
  - **Grade 3–4:** Robo Builders
  - **Grade 5–6:** Cyber Engineers
- **Google Meet–Style Host Invite Links & QR Codes:** Create 1 or 3+ simultaneous tournament links (`/?join=CUP-G12`, `/?join=CUP-G34`, `/?join=CUP-G56`), optional Fair-Start Waiting Lounge, and instant division locking.
- **Live Parent & Spectator Scoreboards + Big-Screen TV Mode:** View individual link leaderboards or `/?spectate=ALL-ROOMS` combined standings with anti-cheat code protection, coder search, and 10-second TV auto-rotation.
- **Vercel Serverless Architecture:**
  - Pre-bundled Node Serverless API (`api/index.js`) + Vite static SPA (`dist/`).
  - Stateless **HMAC-SHA256** Admin authentication (`ADMIN_PIN`, default `2026`) that works seamlessly across serverless cold starts and multi-instance scaling.
  - Real-time Cloud HTTP Live Sync (`/api/sync`) for live leaderboards, live Blockly telemetry, Waiting Lounge match starts, and remote station/heat releases.
  - Automatic **Upstash Redis / Vercel KV** cloud database persistence when connected, with zero-config `/tmp` fallback out of the box.

---

## Deploy to Vercel (1 Minute)

1. Go to [vercel.com/new](https://vercel.com/new) and **Import** this GitHub repository (`steam-robotics-blockly-maze-online`).
2. Keep the default detected settings (`vercel.json` configures everything automatically):
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
3. *(Optional)* Add Environment Variables in Vercel:
   - `ADMIN_PIN` — Your Teacher / Referee PIN (defaults to `2026`).
   - `ADMIN_TOKEN_SECRET` — Any random string for signing Admin tokens.
4. Click **Deploy**! Your live `https://...vercel.app` URL and QR codes will work immediately.

### Recommended for Official Tournaments: Connect Free Cloud KV (Permanent Storage)
Out of the box, Vercel Serverless stores state in warm instance memory (`/tmp`). To ensure scores & backups persist permanently across serverless cold starts and scaling:
1. Open your project in the **Vercel Dashboard → Storage** tab.
2. Click **Create Database → Upstash (Serverless Redis / KV)** (Free tier available) and connect it to your project.
3. Redeploy once—Vercel automatically injects `KV_REST_API_URL` and `KV_REST_API_TOKEN`, and **Admin Monitor** will display **`☁️ Vercel KV Cloud DB Connected`**.

---

## Run Locally
```bash
npm install
npm run build
npm start
```
Then open `http://localhost:3000`.
