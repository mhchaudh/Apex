# APEX

A personal Formula 1 race centre. I wanted one place to check the next Grand Prix, follow the championship and look back at how a race unfolded.

**[Visit APEX](https://apex-dusky-five.vercel.app/)**

## Race weekends

- Weekend schedules, session results and driver and team profiles.
- Championship standings by round and progression charts.
- Historical tyre strategy, pit stops, lap telemetry and race timelines.
- Race previews, recaps and an assistant for F1 questions.

Coverage varies by race and session.

## Where the data comes from

| Source | Data |
| --- | --- |
| [Jolpica F1](https://github.com/jolpica/jolpica-f1) | Calendars, results and standings |
| [OpenF1](https://openf1.org/) | Historical session and telemetry data |
| [Open-Meteo](https://open-meteo.com/) | Weather forecasts |

Data is stored in a 17-table PostgreSQL schema. Imports can resume between batches and use retries, rate limiting and lease-based synchronization. APEX Intelligence retrieves race data for specific questions and streams responses from Gemini.

**Stack:** Next.js App Router, TypeScript, Tailwind CSS, shadcn/ui, Recharts, Drizzle ORM, Neon, Gemini and Vercel.

## Run locally

Requires Node.js 24. Demo data works without a database connection.

```bash
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000).

<details>
<summary>Connect a database and import race data</summary>

Copy [`.env.example`](.env.example) to `.env.local` and set `DATABASE_URL` to your pooled Neon connection string. Optionally set `DATABASE_URL_UNPOOLED` for migrations.

```bash
npm run db:migrate
npm run db:import -- --batch-size=2
```

Repeat until the import reports no remaining work. Set `GEMINI_API_KEY` to enable Gemini responses locally.

</details>

[Schema](src/lib/db/schema.ts) · [Import scripts](scripts/) · [API routes](src/app/api/)

An independent fan project. I used OpenAI Codex to help integrate Gemini, connect the assistant to race data and refine the UI and import workflows.
