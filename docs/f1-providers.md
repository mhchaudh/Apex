# F1 data providers

The clients are available from `@/lib/f1` in Next.js server code, including future route handlers. Both use credential-free HTTPS JSON requests. Importing the module makes no requests. The demo UI has no dependency on the clients.

| Dataset | Provider and endpoint | Client method |
| --- | --- | --- |
| Race calendar and published session schedule | Jolpica `/{season}/races/` | `jolpica.getCalendar(season)` |
| Drivers | Jolpica `/{season}/drivers/` | `jolpica.getDrivers(season)` |
| Constructors | Jolpica `/{season}/constructors/` | `jolpica.getConstructors(season)` |
| Grand Prix classifications and fastest-lap summaries | Jolpica `/{season}/[round/]results/` | `jolpica.getRaceResults(season, round?)` |
| Driver championship standings | Jolpica `/{season}/[round/]driverstandings/` | `jolpica.getDriverStandings(season, round?)` |
| Constructor championship standings | Jolpica `/{season}/[round/]constructorstandings/` | `jolpica.getConstructorStandings(season, round?)` |
| Historical sessions | OpenF1 `/sessions` | `openF1.getSessions(season)`, `openF1.getHistoricalSession(sessionKey)` |
| Lap and sector times | OpenF1 `/laps` | `openF1.getLaps(sessionKey, driverNumber?)` |
| Tyre compounds and stints | OpenF1 `/stints` | `openF1.getStints(sessionKey, driverNumber?)` |
| Pit lane and stationary times | OpenF1 `/pit` | `openF1.getPitStops(sessionKey, driverNumber?)` |
| Session weather | OpenF1 `/weather` | `openF1.getWeather(sessionKey)` |
| Race control messages | OpenF1 `/race_control` | `openF1.getRaceControl(sessionKey)` |
| Car telemetry and approximate track coordinates | OpenF1 `/car_data` and `/location` | `openF1.getCarTelemetry(query)`, `openF1.getCarLocations(query)` |

Jolpica uses its documented Ergast-compatible endpoints under `/ergast/f1`. Season years are explicit. Omitting the round gets all available Grand Prix results or the provider’s latest standings snapshot for the requested season. Calendar metadata may include published future races. Jolpica requests up to 100 records per page and advances by actual record count, including individual results and standings inside grouped response objects. Invalid or changing pagination metadata fails the call. See the [Jolpica API reference](https://github.com/jolpica/jolpica-f1/blob/main/docs/README.md).

OpenF1 uses the free `/v1` historical REST API from the 2023 season onward. Detail queries first verify the numeric session key against session metadata and require an end time at least 30 minutes in the past. Cancelled sessions are excluded. Telemetry methods take `{ sessionKey, driverNumber, from, to }` with timezone-qualified timestamps and a maximum five-minute window. The start is inclusive and the end exclusive, so callers can request adjacent slices. Historical OpenF1 responses are filtered arrays with no documented offset pagination. An earlier pit record may have only the legacy `pit_duration` field, which represents time in the lane. Stationary stop time has separate coverage and may be absent. See the [OpenF1 API reference](https://openf1.org/docs/) and [free access policy](https://openf1.org/#faq).

## Internal format

- All returned records use camelCase and include `source`. Jolpica race and standings records use numeric `season` and `round`. OpenF1 records use numeric `sessionKey` and `meetingKey`. Provider identifiers stay in their own namespace. A Jolpica driver ID or permanent number does not establish identity for an OpenF1 sample. Cross-provider joins need an explicit mapping.
- Jolpica's numeric strings are parsed to numbers. Timestamps are normalized to UTC ISO strings while preserving fractional precision. A date known without a start time stays a calendar date with `startsAt: null`. Measurement fields carry units in their names where applicable. OpenF1 coordinates stay in the provider's track coordinate system.
- Missing optional fields map to `null` and empty result sets to `[]`. The clients reject invalid types in the fields they consume. Unknown upstream fields can be added without breaking existing callers. No missing timing, positions, or points are inferred.

## Request handling

Per-process sliding windows enforce the providers’ unauthenticated limits, currently 4 requests per second and 500 per hour for Jolpica and 3 per second and 30 per minute for OpenF1. Separate serverless instances may share an IP quota and need a shared cache or quota coordinator before high-volume use. Each request attempt has an eight-second timeout. Transient failures get at most two retries with backoff. The client honours `Retry-After` and surfaces the error when the required delay exceeds its wait budget. Callers receive `F1ProviderError` with provider, endpoint, error code, and HTTP status or retry delay when available. See [Jolpica rate limits](https://github.com/jolpica/jolpica-f1/blob/main/docs/rate_limits.md) and [OpenF1 free-tier limits](https://openf1.org/).

The optional local-only synthetic tests can be run with `node --test tests/*.test.mts` on Node.js 24. The fixtures use no network calls or credentials.

The [database import guide](neon.md) covers how Jolpica seasons and sprint classifications, and OpenF1 historical session data, are stored.
