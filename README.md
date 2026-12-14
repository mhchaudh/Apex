# APEX

I built APEX as a personal Formula 1 race centre. I wanted one place to see what’s on next, catch up on a Grand Prix, and dig into how a race unfolded. APEX brings together weekend schedules and results, driver and team profiles, championship standings by round, and historical analysis for tyre strategy, pit stops, race timelines, and lap telemetry. Coverage varies by race and session.

APEX Intelligence is the built-in F1 assistant. It uses APEX’s race data for questions about specific weekends and Gemini for general F1 explanations. Upcoming weekends can have a race preview, and completed weekends can have a recap.

## Tech Stack

- Next.js App Router, React, TypeScript, Tailwind CSS, and shadcn/ui
- Recharts for championship progression and telemetry comparisons
- Neon PostgreSQL and Drizzle ORM for race data and synchronization history
- Jolpica F1 for calendars, race results, and championship standings, OpenF1 for historical session data, and Open-Meteo for forecasts
- Google Gemini for APEX Intelligence, Vercel Hobby for hosting, and Vercel Cron for daily synchronization

I used OpenAI Codex to help integrate Gemini, connect the assistant to APEX’s race data, and refine the interface and data import workflows.

## Run Locally

You’ll need Node.js 24 and npm. To start the app with its demo data, run:

```bash
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000) in your browser.

To use a Neon database, copy [`.env.example`](.env.example) to `.env.local` and set `DATABASE_URL` to your pooled connection string. You can also set `DATABASE_URL_UNPOOLED` to the direct connection string for migrations. Apply the migrations and import racing data in batches:

```bash
npm run db:migrate
npm run db:import -- --batch-size=2
```

Repeat the import until it reports no remaining work. To enable Gemini responses locally, set `GEMINI_API_KEY` to a key from a free-tier Google AI Studio project.

## Live Site

[apex-dusky-five.vercel.app](https://apex-dusky-five.vercel.app/)
