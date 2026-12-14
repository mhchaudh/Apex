<h1 align="center"><img src="readme-assets/title.svg" alt="APEX" width="100%"></h1>

<p align="center">
  <a href="https://apex-dusky-five.vercel.app/">Live site</a> &nbsp;·&nbsp;
  <a href="#features">Features</a> &nbsp;·&nbsp;
  <a href="#setup">Setup</a> &nbsp;·&nbsp;
  <a href="#checks">Checks</a>
</p>

**APEX** is a Formula 1 web app for following a season and reviewing individual race weekends. It connects the calendar, championship tables and driver profiles to the results and telemetry behind them.

## Features

| View | What's included |
| --- | --- |
| [Calendar](https://apex-dusky-five.vercel.app/calendar) | Session times, circuit details, forecasts and race previews |
| [Race weekend](https://apex-dusky-five.vercel.app/calendar/2026/2026-5?section=strategy) | Session results, race recaps, event timelines, tyre stints and pit stops |
| [Championship](https://apex-dusky-five.vercel.app/standings) | Driver and constructor standings by round, points progression and season profiles |
| [Insights](https://apex-dusky-five.vercel.app/insights) | Sector times and two-lap comparisons of speed, throttle, braking and gear |
| [APEX Intelligence](https://apex-dusky-five.vercel.app/ai) | Questions about specific races, driver comparisons and general F1 explanations |

<details>
<summary><strong>Screenshot and example</strong> · Telemetry at the Canadian Grand Prix</summary>

![Russell and Verstappen on lap 10 in Montréal, with sector times and four telemetry charts](readme-assets/canada-lap-10.png)

In **Insights**, select the 2026 Canadian Grand Prix, the race session and lap 10 for George Russell and Max Verstappen. The sector times show a gap of 0.681 seconds, including 0.347 seconds in sector two.

The charts [align samples by elapsed time](src/lib/telemetry/sampling.ts). At the same timestamp the cars may be at different points on the circuit.

</details>

## Data and architecture

The Next.js app uses TypeScript, React and Recharts. [Jolpica F1 and OpenF1 clients](src/lib/f1) supply schedules, classifications and session data. [Open-Meteo](src/lib/race-preview/forecast.ts) supplies forecasts. Older races may have results without lap telemetry.

- **Storage.** Drizzle maps race data and import history to [PostgreSQL tables](src/lib/db/schema.ts). The [batch importer](src/lib/db/import.ts) can resume interrupted work. Vercel Cron runs a [daily sync](src/lib/db/daily-sync.ts).
- **Analysis.** The [strategy calculations](src/lib/strategy/stints.ts) exclude pit laps, out-laps and caution periods when comparing pace across a tyre stint.
- **Assistant.** Gemini uses [race data tools](src/lib/ai/tools/registry.ts) to look up results, standings and strategy for the selected weekend.

## Setup

With Node.js 24 and npm, run these commands from the repository root.

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). The bundled demo works without credentials.

<details>
<summary><strong>Optional configuration</strong> · Neon PostgreSQL, historical data and Gemini</summary>

Copy [`.env.example`](.env.example) to `.env.local`. Set `DATABASE_URL` to the pooled Neon connection string. Use `DATABASE_URL_UNPOOLED` for a separate direct migration connection.

```sh
npm run db:migrate
npm run db:import -- --batch-size=2
```

Repeat the import command until no work remains. To enable model responses, set `GEMINI_API_KEY` in `.env.local` and restart the dev server.

</details>

## Checks

```sh
npm run typecheck
npm run lint
```

For a manual check, switch seasons and confirm that the calendar and standings both update.

---

<sub>I used OpenAI Codex to help with Gemini integration, the interface and the data importer.</sub>
