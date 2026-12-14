# APEX

A personal Formula 1 race centre.

[Open APEX](https://apex-dusky-five.vercel.app/) · `Next.js` `TypeScript` `PostgreSQL` `Gemini`

I wanted one place to see what's on next, catch up on a Grand Prix and dig into how a race unfolded.

| 3 data sources | 17 database tables | Streaming AI responses |
| :---: | :---: | :---: |

## Race centre

| Area | What's available |
| --- | --- |
| Race weekends | Schedules, session results, previews and recaps |
| Championships | Driver and constructor standings by round |
| Race analysis | Tyre strategy, pit stops, race timelines and lap telemetry |
| APEX Intelligence | F1 questions answered using race data and Gemini |

Coverage varies by race and session.

## Data pipeline

```text
Jolpica F1     OpenF1      Open-Meteo
     |            |            |
     +------------+------------+
                  |
        Import / scheduled sync
                  |
         PostgreSQL / Drizzle
                  |
        Next.js API + interface
                  |
         APEX Intelligence
```

Imports are resumable and use rate limiting, retries and lease-based synchronization. APEX Intelligence retrieves relevant race data for weekend-specific questions and uses Gemini for general F1 explanations.

## Stack

| Area | Tools |
| --- | --- |
| Interface | Next.js App Router, React, TypeScript, Tailwind CSS, shadcn/ui |
| Charts | Recharts |
| Data | Neon PostgreSQL, Drizzle ORM |
| Assistant | Google Gemini |
| Hosting | Vercel, Vercel Cron |

I used OpenAI Codex to help integrate Gemini, connect the assistant to race data and refine the interface and import workflows.

## Run locally

Requires Node.js 24 and npm. The demo dataset works without database credentials.

```bash
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000).

For live data, copy [`.env.example`](.env.example) to `.env.local` and set `DATABASE_URL` to your pooled Neon connection string. Optionally set `DATABASE_URL_UNPOOLED` for migrations.

```bash
npm run db:migrate
npm run db:import -- --batch-size=2
```

Repeat imports until no work remains. Set `GEMINI_API_KEY` to enable Gemini responses locally.

[Database schema](src/lib/db/schema.ts) · [Import scripts](scripts/) · [API routes](src/app/api/)

APEX is an independent fan project.
