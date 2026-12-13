import { parseArgs } from "node:util";
import { withDatabase } from "../src/lib/db/connection.ts";
import { importBatch } from "../src/lib/db/import.ts";
import { F1ProviderError } from "../src/lib/f1/transport.ts";

try {
  const { values } = parseArgs({ options: { "batch-size": { type: "string", default: "2" }, "standings-only": { type: "boolean" } } });
  const batchSize = Number(values["batch-size"]);
  if (!Number.isSafeInteger(batchSize) || batchSize < 1 || batchSize > 10) {
    throw new Error("Use --batch-size with an integer from 1 to 10");
  }
  if (!process.env.DATABASE_URL) throw new Error("Set DATABASE_URL before running the import");

  const summary = await withDatabase(db => importBatch(db, batchSize, undefined, undefined, values["standings-only"] ? "standings" : "full"));
  console.log(JSON.stringify(summary, null, 2));
} catch (error) {
  if (error instanceof F1ProviderError) {
    console.error(error.message);
  } else if (error instanceof Error && /^(Use --batch-size|Set DATABASE_URL)/.test(error.message)) {
    console.error(error.message);
  } else {
    // Driver errors can include connection details or SQL parameters.
    console.error("Import failed. Check the database configuration, migrations and synchronization history.");
  }
  process.exitCode = 1;
}
