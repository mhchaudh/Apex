# Neon database and initial import

## Set up a database

1. Create a Neon Free project. In the Neon console, choose a connection string for the database and branch you want to use. For Vercel, add the pooled connection string as a server-side environment variable in the relevant deployment environments. [Neon connection guide](https://neon.com/docs/connect/connect-from-any-app)
2. For local work, copy `.env.example` to `.env.local` and fill in the variables below. The import and migration commands also accept variables already exported in the shell. Keep connection strings in local or deployment secrets.
3. Install dependencies with `npm ci` on Node.js 24.

| Variable | Use |
| --- | --- |
| `DATABASE_URL` | Pooled Neon PostgreSQL URL used by the importer and server-side Drizzle connection. The URL supplied by Neon includes SSL settings. |
| `DATABASE_URL_UNPOOLED` | Optional direct URL preferred by the migration command. If omitted, migrations use `DATABASE_URL`. Set both URLs to the same database and branch when migrating and importing together. |
| `CRON_SECRET` | Reserved for future scheduled synchronization. The initial importer does not require it. |

The Next.js server entry point is `@/lib/db`. Its `withDatabase` function creates a Neon WebSocket pool for the operation and closes it when the operation finishes. The importer uses interactive transactions for checkpoints and data writes. The demo routes do not connect to the database. Use the Node.js runtime for future route handlers that call this code. [Drizzle Neon driver guide](https://orm.drizzle.team/docs/connect-neon)

## Migrations

Apply the migrations to the configured database.

```sh
npm run db:migrate
```

When changing the schema, generate a migration, review the SQL and snapshot, then apply it.

```sh
npm run db:generate -- --name describe_schema_change
npm run db:migrate
```

Generation can run without a connection string. Migration files live in `drizzle/`. Run migrations separately from the Vercel build so deployments only use schema changes that have been applied. [Neon and Drizzle migrations](https://neon.com/docs/guides/drizzle-migrations)

## Initial import

```sh
npm run db:import
npm run db:import -- --batch-size=4
```

The importer checks Jolpica's published season list and calendars to select the latest season that has started and the previous started season. It marks a season complete when Jolpica publishes results for the final scheduled round. It refreshes calendar metadata on each invocation and processes up to two pending tasks by default. The batch size accepts 1–10. Keep repeated invocations spaced within the providers' published rate limits. An OpenF1 session can use six requests in addition to the season discovery calls, so batches of two to four are a practical starting point. [Jolpica seasons](https://github.com/jolpica/jolpica-f1/blob/main/docs/endpoints/seasons.md) · [OpenF1 free limits](https://openf1.org/)

Run the same command again to continue. Each successful task is skipped on later invocations. The report shows successful and skipped tasks, waiting or busy tasks, and remaining tasks that the invocation did not visit. Unpublished results are deferred for 15 minutes so later tasks can proceed. A provider or database error stops the batch. Completed tasks remain committed, and a later run retries the failed task. Interrupted tasks can be claimed after their ten-minute lease expires. The affected rows and checkpoint commit together, and an expired owner cannot overwrite data written by a newer attempt. The command is an initial backfill. It does not refresh completed result or session-detail checkpoints when providers publish later corrections.

Jolpica contributes calendar metadata, driver and constructor identities, Grand Prix and published sprint classifications, and round-by-round championships. A season entry records the driver, constructor, and car number observed in a classification. The same driver can have multiple entries within a season and different entries in another season. [Jolpica sprint reference](https://github.com/jolpica/jolpica-f1/blob/main/docs/endpoints/sprint.md)

OpenF1 contributes historical sessions from 2023 onward, laps, stints, pit stops, weather, and race control. A meeting is linked when its historical Race session has a unique UTC race date in both providers for the same season. Meetings without a historical Race anchor or with ambiguous dates are left unmatched. OpenF1 measurements retain their session driver numbers. The importer makes no cross-provider identity guesses for practice drivers or substitutions. Qualifying and practice classifications are outside the initial import. The importer does not request or store high-frequency car telemetry or locations. [OpenF1 API reference](https://openf1.org/docs/)

Local synthetic tests use in-memory PostgreSQL through PGlite and require no credentials or network requests. Local fixtures under `tests/` are excluded from Git.
