import assert from "node:assert/strict";
import { test } from "node:test";
import { createJolpicaClient } from "../src/lib/f1/jolpica.ts";
import { createOpenF1Client } from "../src/lib/f1/openf1.ts";
import { createRateLimiter, createTransport, F1ProviderError } from "../src/lib/f1/transport.ts";

const season = 2024;
const driver = { driverId: "sample_driver", givenName: "Ari", familyName: "Vale" };
const constructor = { constructorId: "sample_team", name: "Sample Team" };
const race = {
  season: String(season),
  round: "1",
  raceName: "Sample Grand Prix",
  date: "2024-04-07",
  Circuit: {
    circuitId: "sample_circuit",
    circuitName: "Sample Circuit",
    Location: { lat: "12.5", long: "-45.5" },
  },
  Qualifying: { date: "2024-04-06", time: "13:00:00Z" },
};

const session = {
  session_key: 101,
  meeting_key: 42,
  year: season,
  circuit_key: 21,
  circuit_short_name: "Sample Circuit",
  session_type: "Race",
  session_name: "Race",
  date_start: "2024-04-07T15:00:00+02:00",
  date_end: "2024-04-07T17:00:00+02:00",
};
const sessionRow = { session_key: 101, meeting_key: 42 };
const driverRow = { ...sessionRow, driver_number: 7 };
const sampleDate = "2024-04-07T13:01:01.123456Z";
const query = {
  sessionKey: 101,
  driverNumber: 7,
  from: "2024-04-07T13:01:00Z",
  to: "2024-04-07T13:02:00Z",
};

function clientOptions(respond: (url: URL) => unknown) {
  const urls: URL[] = [];
  const fetch: typeof globalThis.fetch = async (input, init) => {
    assert(init?.signal);
    assert.equal(init.redirect, "error");
    assert.equal(new Headers(init.headers).has("Authorization"), false);
    const url = new URL(String(input));
    urls.push(url);
    return Response.json(respond(url));
  };
  return { fetch, urls, limiter: createRateLimiter([{ count: 100, windowMs: 1000 }]) };
}

function envelope(table: string, field: string, rows: unknown[], total = rows.length, offset = 0, limit = 100) {
  return { MRData: { [table]: { [field]: rows }, limit: String(limit), offset: String(offset), total: String(total) } };
}

test("Jolpica normalizes the calendar, drivers and constructors", async () => {
  const options = clientOptions(url => {
    assert.equal(url.origin, "https://api.jolpi.ca");
    assert.equal(url.searchParams.get("limit"), "100");
    switch (url.pathname) {
      case "/ergast/f1/2024/races/": return envelope("RaceTable", "Races", [race]);
      case "/ergast/f1/2024/drivers/": return envelope("DriverTable", "Drivers", [driver]);
      case "/ergast/f1/2024/constructors/": return envelope("ConstructorTable", "Constructors", [constructor]);
      default: throw new Error("Unexpected endpoint");
    }
  });
  const client = createJolpicaClient(options);
  const [calendar] = await client.getCalendar(season);
  assert.equal(calendar.source, "jolpica");
  assert.equal(calendar.circuit.longitude, -45.5);
  assert.equal(calendar.startsAt, null);
  assert.equal(calendar.sessions[0].startsAt, "2024-04-06T13:00:00.000000000Z");
  assert.equal((await client.getDrivers(season))[0].permanentNumber, null);
  assert.equal((await client.getConstructors(season))[0].constructorId, "sample_team");
});

test("Jolpica paginates results inside repeated race groups using returned record counts", async () => {
  const options = clientOptions(url => {
    const offset = Number(url.searchParams.get("offset"));
    const result = { number: "7", position: String(offset + 1), positionText: "1", points: "0.5", Driver: driver };
    return envelope("RaceTable", "Races", [{ ...race, Results: [result] }], 2, offset, 1);
  });
  const results = await createJolpicaClient(options).getRaceResults(season, 1);
  assert.deepEqual(results.map(item => item.position), [1, 2]);
  assert.equal(results[0].points, 0.5);
  assert.equal(results[0].constructor, null);
  assert.deepEqual(options.urls.map(url => url.searchParams.get("offset")), ["0", "1"]);
  assert(options.urls.every(url => url.pathname === "/ergast/f1/2024/1/results/"));
});

test("Jolpica handles unranked standings and seasons without constructor standings", async () => {
  const options = clientOptions(url => {
    if (url.pathname.endsWith("/constructorstandings/")) {
      return envelope("StandingsTable", "StandingsLists", []);
    }
    const row = { positionText: "E", points: "0", wins: "2", Driver: driver, Constructors: [constructor] };
    return envelope("StandingsTable", "StandingsLists", [{ season: "2024", round: "8", DriverStandings: [row] }], 1);
  });
  const client = createJolpicaClient(options);
  const [standing] = await client.getDriverStandings(season);
  assert.equal(standing.position, null);
  assert.equal(standing.round, 8);
  assert.equal(standing.constructors[0].constructorId, "sample_team");
  assert.deepEqual(await client.getConstructorStandings(season), []);
});

test("Jolpica validates constructor standings and rejects broken pagination", async () => {
  const row = { position: "1", positionText: "1", points: "2.5", wins: "2", Constructor: constructor };
  const options = clientOptions(() => envelope("StandingsTable", "StandingsLists",
    [{ season: "2024", round: "8", ConstructorStandings: [row] }], 1));
  const [standing] = await createJolpicaClient(options).getConstructorStandings(season);
  assert.equal(standing.points, 2.5);
  const stalled = clientOptions(() => envelope("RaceTable", "Races", [], 10));
  await assert.rejects(createJolpicaClient(stalled).getCalendar(season), { code: "invalid-response" });
  assert.equal(stalled.urls.length, 1);
});

test("OpenF1 discovers only historical, uncancelled sessions and refuses live or symbolic keys", async () => {
  const live = { ...session, session_key: 102, date_end: "2024-04-07T15:10:00Z" };
  const cancelled = { ...session, session_key: 103, is_cancelled: true };
  const options = clientOptions(url => url.searchParams.has("year") ? [session, live, cancelled] : [live]);
  const client = createOpenF1Client({ ...options, now: () => Date.parse("2024-04-07T15:35:00Z") });
  const sessions = await client.getSessions(season);
  assert.deepEqual(sessions.map(item => item.sessionKey), [101]);
  assert.equal(sessions[0].startsAt, "2024-04-07T13:00:00.000000000Z");
  assert.match(decodeURIComponent(options.urls[0].search), /date_end<=2024-04-07T15:05:00/);
  await assert.rejects(client.getLaps(102), { code: "unavailable" });
  // @ts-expect-error Exercise the runtime guard for a caller without TypeScript.
  await assert.rejects(client.getLaps("latest"), { code: "invalid-input" });
  assert(options.urls.every(url => url.pathname === "/v1/sessions"));
});

test("OpenF1 normalizes laps, stints, pit stops, weather and race control", async () => {
  const endpoints: Record<string, unknown> = {
    sessions: [session],
    laps: [{ ...driverRow, lap_number: 1, lap_duration: null, duration_sector_1: 19.6 }],
    stints: [{ ...driverRow, stint_number: 1, compound: "SOFT", lap_start: 1, tyre_age_at_start: 0 }],
    pit: [
      { ...driverRow, date: sampleDate, lap_number: 1, pit_duration: 21 },
      { ...driverRow, date: sampleDate, lap_number: 10, lane_duration: 22, pit_duration: 23, stop_duration: 2.5 },
    ],
    weather: [{ ...sessionRow, date: sampleDate, air_temperature: 20.4, rainfall: 0 }],
    race_control: [{ ...sessionRow, date: sampleDate, message: "TRACK CLEAR", flag: "GREEN" }],
  };
  const options = clientOptions(url => endpoints[url.pathname.split("/").at(-1) ?? ""]);
  const client = createOpenF1Client(options);
  const [lap] = await client.getLaps(101, 7);
  assert.equal(lap.durationSeconds, null);
  assert.equal(lap.sector1Seconds, 19.6);
  assert.equal((await client.getStints(101))[0].tyreAgeAtStartLaps, 0);
  assert.deepEqual((await client.getPitStops(101)).map(({ laneDurationSeconds, stopDurationSeconds }) =>
    [laneDurationSeconds, stopDurationSeconds]), [[21, null], [22, 2.5]]);
  assert.equal((await client.getWeather(101))[0].rainfall, false);
  assert.equal((await client.getRaceControl(101))[0].driverNumber, null);
});

test("OpenF1 bounds telemetry by driver and half-open time range", async () => {
  const options = clientOptions(url => {
    if (url.pathname.endsWith("/sessions")) return [session];
    assert.equal(url.origin, "https://api.openf1.org");
    assert.equal(url.searchParams.get("driver_number"), "7");
    assert.match(decodeURIComponent(url.search), /&date>=2024-04-07T13:01:00\.0+Z&date<2024-04-07T13:02:00\.0+Z$/);
    return [{ ...driverRow, date: sampleDate, speed: 278, drs: 0, x: -430 }];
  });
  const client = createOpenF1Client(options);
  const [sample] = await client.getCarTelemetry(query);
  assert.equal(sample.speedKph, 278);
  assert.equal(sample.drsCode, 0);
  assert.equal(sample.timestamp, "2024-04-07T13:01:01.123456000Z");
  assert.equal((await client.getCarLocations(query))[0].x, -430);
  await assert.rejects(client.getCarTelemetry({ ...query, to: "2024-04-07T13:07:00Z" }), { code: "invalid-input" });
  const outside = clientOptions(url => url.pathname.endsWith("/sessions") ? [session] :
    [{ ...driverRow, date: query.to }]);
  await assert.rejects(createOpenF1Client(outside).getCarTelemetry(query), { code: "invalid-response" });
});

test("OpenF1 rejects malformed data and mismatched session records", async () => {
  const options = clientOptions(url => url.pathname.endsWith("/sessions") ? [session] :
    [{ ...driverRow, lap_number: 1, lap_duration: "80" }]);
  await assert.rejects(createOpenF1Client(options).getLaps(101), {
    code: "invalid-response",
    message: /lap_duration/,
  });
  const mismatch = clientOptions(url => url.pathname.endsWith("/sessions") ? [session] :
    [{ ...driverRow, session_key: 102, lap_number: 1 }]);
  await assert.rejects(createOpenF1Client(mismatch).getLaps(101), { code: "invalid-response" });
});

test("OpenF1 recognizes its empty-result 404 without hiding other 404s", async () => {
  for (const detail of ["No results found.", "Not Found"]) {
    const client = createOpenF1Client({
      limiter: createRateLimiter([{ count: 20, windowMs: 1000 }]),
      fetch: async input => new URL(String(input)).pathname.endsWith("/sessions")
        ? Response.json([session])
        : Response.json({ detail }, { status: 404 }),
    });
    if (detail === "No results found.") {
      assert.deepEqual(await client.getLaps(101), []);
    } else {
      await assert.rejects(client.getLaps(101), { code: "http", status: 404 });
    }
  }
});

const url = new URL("https://api.openf1.org/v1/sessions");
const makeLimiter = () => createRateLimiter([{ count: 20, windowMs: 1000 }]);

test("transport honours Retry-After and caps attempts", async () => {
  let now = 0;
  let attempts = 0;
  const delays: number[] = [];
  const wait = async (ms: number) => { delays.push(ms); now += ms; };
  const get = createTransport("openf1", {
    limiter: createRateLimiter([{ count: 20, windowMs: 1000 }], () => now, wait),
    wait,
    fetch: async () => {
      attempts++;
      return new Response(null, { status: attempts === 1 ? 429 : 503, headers: { "Retry-After": "1" } });
    },
  });
  await assert.rejects(get(url, data => data), { code: "http", status: 503, retryAfterMs: 1000 });
  assert.deepEqual(delays, [1000, 1000]);
  assert.equal(attempts, 3);
});

test("transport does not retry permanent HTTP errors, long Retry-After, or invalid JSON", async () => {
  for (const fixture of [
    { response: () => new Response(null, { status: 403 }), code: "http" },
    { response: () => new Response(null, { status: 429, headers: { "Retry-After": "60" } }), code: "http" },
    { response: () => new Response("invalid"), code: "invalid-response" },
  ]) {
    let attempts = 0;
    const get = createTransport("openf1", {
      limiter: makeLimiter(),
      fetch: async () => { attempts++; return fixture.response(); },
    });
    await assert.rejects(get(url, data => data), { code: fixture.code });
    assert.equal(attempts, 1);
  }
});

test("transport aborts slow requests and reports a timeout after bounded retries", async () => {
  let attempts = 0;
  const get = createTransport("openf1", {
    limiter: makeLimiter(),
    timeoutMs: 5,
    wait: async () => undefined,
    fetch: async (_input, init) => {
      attempts++;
      return new Promise((_resolve, reject) => {
        const keepAlive = setTimeout(() => reject(new Error("Abort signal was not delivered")), 500);
        init?.signal?.addEventListener("abort", () => {
          clearTimeout(keepAlive);
          reject(init.signal?.reason);
        }, { once: true });
      });
    },
  });
  await assert.rejects(get(url, data => data), (error: unknown) =>
    error instanceof F1ProviderError && error.code === "timeout");
  assert.equal(attempts, 3);
});

test("rate limiter enforces burst and sustained windows across concurrent callers", async () => {
  let now = 0;
  const limiter = createRateLimiter([{ count: 2, windowMs: 1000 }, { count: 3, windowMs: 10_000 }], () => now,
    async (delay) => { now += delay; });
  assert.deepEqual(await Promise.all([limiter.acquire(0), limiter.acquire(0), limiter.acquire(0)]), [true, true, false]);
  assert.equal(await limiter.acquire(1000), true);
  assert.equal(now, 1000);
  assert.equal(await limiter.acquire(8999), false);
  assert.equal(await limiter.acquire(9000), true);
  assert.equal(now, 10_000);
});
