import "./load-env";
import { runSheetsWorker } from "../src/server/sheets/worker";
import { getDatabase } from "../src/server/db";
runSheetsWorker({ maxJobs: 3 })
  .then((result) => console.log(JSON.stringify(result)))
  .catch(() => {
    console.error(
      "Google Sheets worker could not run. Check server configuration and database access.",
    );
    process.exitCode = 1;
  })
  .finally(() => getDatabase().$disconnect());
