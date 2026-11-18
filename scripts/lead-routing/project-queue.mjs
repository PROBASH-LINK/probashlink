import { pathToFileURL } from "node:url";
import { runQueue } from "../../src/lib/lead-routing/projection-worker.mjs";
export { runQueue, projectRefs } from "../../src/lib/lead-routing/projection-worker.mjs";

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  if (process.argv.length !== 3 || process.argv[2] !== "--once")
    throw Error("Use --once for a bounded batch");
  try {
    console.log(JSON.stringify(await runQueue(process.env)));
  } catch {
    console.error(
      "Routing worker stopped. Inspect the private central delivery journal and deployment configuration.",
    );
    process.exitCode = 1;
  }
}
