# APEX

I built APEX to follow Formula 1. I wanted to check the start time for the next race, then come back on Sunday evening and see where the drivers made up time.

**[Open APEX](https://apex-dusky-five.vercel.app/)** &nbsp; · &nbsp; [Compare laps](https://apex-dusky-five.vercel.app/insights) &nbsp; · &nbsp; [Tyre strategy](https://apex-dusky-five.vercel.app/calendar/2026/2026-5?section=strategy)

## Where did Russell find 0.681 seconds?

On lap 10 of the 2026 Canadian Grand Prix, George Russell was quicker than Max Verstappen in all three sectors. Just over half the gap came in sector two, where Russell gained **0.347 seconds**.

[![APEX comparing Russell and Verstappen on lap 10 in Canada, with sector times and traces for speed, throttle, braking and gear](readme-assets/canada-lap-10.png)](https://apex-dusky-five.vercel.app/insights)

To try it, open **Insights**, select the 2026 Canadian Grand Prix and choose **Race**. Pick both drivers, select lap 10 for each and click **Compare laps**.

The charts line up by [elapsed time](src/lib/telemetry/sampling.ts). At the 40-second mark the cars can be at different points on the circuit. Use the sector times to measure the gap and the traces to see what each driver was doing.

## Behind the charts

[The TypeScript importer](scripts/import-f1.mts) pulls calendars, results and standings from Jolpica F1. OpenF1 supplies historical sessions and telemetry, and Open-Meteo supplies forecasts. A daily sync updates PostgreSQL. Coverage varies by weekend.

For tyre comparisons, [the stint calculation](src/lib/strategy/stints.ts) skips the opening lap, pit laps, out-laps and periods under caution. It needs six clean laps to compare the first three with the last three.

[APEX Intelligence](https://apex-dusky-five.vercel.app/ai) can look up race data for a particular weekend and use Gemini to explain strategy and answer F1 questions.

## Run with demo data

Start the Next.js app with Node.js 24 and npm from the repository root.

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). The demo runs without a database or API keys.

<details>
<summary>Import historical seasons and enable Gemini</summary>

Copy [`.env.example`](.env.example) to `.env.local`. Set `DATABASE_URL` to a pooled Neon PostgreSQL connection string. For a separate migration connection, set `DATABASE_URL_UNPOOLED` to the direct URL.

```sh
npm run db:migrate
npm run db:import -- --batch-size=2
```

Repeat the import until it reports no remaining work. The importer records progress between batches. To enable Gemini responses, add `GEMINI_API_KEY` to `.env.local` and restart the dev server.

</details>

I used OpenAI Codex to help connect Gemini to the race data, refine the interface and work on the importer.
