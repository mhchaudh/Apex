<h1 align="center"><img src="readme-assets/title.svg" alt="APEX" width="100%"></h1>

<p align="center">
  <a href="https://apex-dusky-five.vercel.app/">Live site</a> &nbsp;·&nbsp;
  <a href="#features">Features</a> &nbsp;·&nbsp;
  <a href="#data-and-architecture">Data</a> &nbsp;·&nbsp;
  <a href="#setup">Setup</a> &nbsp;·&nbsp;
  <a href="#checks">Checks</a>
</p>

<p align="center">
  <code>Next.js</code> <code>React</code> <code>TypeScript</code> <code>PostgreSQL</code> <code>Drizzle&nbsp;ORM</code> <code>Recharts</code> <code>Gemini</code> <code>Vercel&nbsp;Cron</code>
</p>

**APEX** is a Formula 1 race centre. The season view covers the calendar, driver profiles and both championships. Each Grand Prix has a weekend view with session results, pit stops, tyre stints and lap data.

## <img src="readme-assets/section-01.svg" width="42" alt="" align="absmiddle">Features

| View | What's included |
| --- | --- |
| **[Calendar](https://apex-dusky-five.vercel.app/calendar)** | Session times, circuit details, forecasts and race previews |
| **[Race weekend](https://apex-dusky-five.vercel.app/calendar/2026/2026-5?section=strategy)** | Session results, race recaps, event timelines, tyre stints and pit stops |
| **[Championship](https://apex-dusky-five.vercel.app/standings)** | Driver and constructor standings by round, points progression and season profiles |
| **[Insights](https://apex-dusky-five.vercel.app/insights)** | Sector times and two-lap comparisons of speed, throttle, braking and gear |
| **[APEX Intelligence](https://apex-dusky-five.vercel.app/ai)** | Questions about specific races, driver comparisons and general F1 explanations |

## <img src="readme-assets/section-02.svg" width="42" alt="" align="absmiddle">Data and architecture

APEX gets schedules and results from Jolpica F1, session data from OpenF1 and forecasts from [Open-Meteo](src/lib/race-preview/forecast.ts). The [F1 clients](src/lib/f1) handle both racing APIs. Older races may have results without lap telemetry.

**Imports and storage**<br>
Drizzle maps race data and import history to [PostgreSQL tables](src/lib/db/schema.ts). The [batch importer](src/lib/db/import.ts) can resume interrupted imports. Vercel Cron runs a [daily sync](src/lib/db/daily-sync.ts).

**Strategy and telemetry**<br>
The [stint calculations](src/lib/strategy/stints.ts) exclude pit laps, out-laps and caution periods when comparing pace. The Recharts plots [align laps by elapsed time](src/lib/telemetry/sampling.ts), so the cars can be at different points on the circuit at the same timestamp.

**Race questions**<br>
Gemini uses [race data tools](src/lib/ai/tools/registry.ts) to look up results, standings and strategy for the selected weekend.

## <img src="readme-assets/section-03.svg" width="42" alt="" align="absmiddle">Setup

The bundled demo runs without credentials. Use **Node.js 24** and **npm** from the repository root.

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000).

<details>
<summary><strong>Optional configuration</strong> · Neon PostgreSQL, historical data and Gemini</summary>

Copy [`.env.example`](.env.example) to `.env.local`. Set `DATABASE_URL` to the pooled Neon connection string. Use `DATABASE_URL_UNPOOLED` for a separate direct migration connection.

```sh
npm run db:migrate
npm run db:import -- --batch-size=2
```

Repeat the import command until no work remains. To enable model responses, set `GEMINI_API_KEY` in `.env.local` and restart the dev server.

</details>

## <img src="readme-assets/section-04.svg" width="42" alt="" align="absmiddle">Checks

```sh
npm run typecheck
npm run lint
```

For a manual check, switch seasons and confirm that the calendar and standings both update.

---

<sub>I used OpenAI Codex to help with Gemini integration, the interface and the data importer.</sub>
