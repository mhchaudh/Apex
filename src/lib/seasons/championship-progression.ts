import "server-only";

import { eq } from "drizzle-orm";
import { unstable_cache } from "next/cache";
import type { ProgressionStanding } from "@/data/championship-progression";
import type { Championship } from "@/data/standings";
import { constructors, constructorStandings, drivers, driverStandings, withDatabase } from "../db/index";
import { f1DataTag } from "./cache-tag";

export const loadProgressionStandings = unstable_cache(
  async (year: number, kind: Championship): Promise<ProgressionStanding[]> => {
    if (!process.env.DATABASE_URL) return [];
    return withDatabase(async db => {
      if (kind === "constructors") {
        return db.select({
          id: constructors.id, name: constructors.name, round: constructorStandings.round,
          points: constructorStandings.points, position: constructorStandings.position,
        }).from(constructorStandings).innerJoin(constructors, eq(constructors.id, constructorStandings.constructorId))
          .where(eq(constructorStandings.season, year));
      }
      const rows = await db.select({
        id: drivers.id, givenName: drivers.givenName, familyName: drivers.familyName, round: driverStandings.round,
        points: driverStandings.points, position: driverStandings.position,
      }).from(driverStandings).innerJoin(drivers, eq(drivers.id, driverStandings.driverId))
        .where(eq(driverStandings.season, year));
      return rows.map(({ givenName, familyName, ...row }) => ({ ...row, name: `${givenName} ${familyName}` }));
    });
  },
  ["championship-progression-v1"],
  { tags: [f1DataTag], revalidate: 60 },
);
