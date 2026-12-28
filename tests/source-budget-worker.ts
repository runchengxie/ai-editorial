// A fresh Node process, including a fresh dispatcher and in-memory rate policy. No sockets.
import { setTimeout as wait } from "node:timers/promises";
import { MockAgent, setGlobalDispatcher } from "undici";
import { config } from "@aihot/backend/config";
import { fetchListing } from "@aihot/backend/sources/listing-fetch";
import { guardedFetch } from "@aihot/backend/lib/http-fetch";
import { SourceReadRefusedError } from "@aihot/backend/lib/source-rate";

const agent = new MockAgent();
agent.disableNetConnect();
setGlobalDispatcher(agent);
config.allowPrivateNetworkFetch = true;
config.egressProxyUrl = null;
const [origin, mode, code, delay] = process.argv.slice(2);
let start = 0, end = 0;
agent.get(origin!).intercept({ path: "/fixture" }).reply(Number(code), () => {
  start = Date.now();
  return wait(200).then(() => { end = Date.now(); return "fixture"; });
}, { headers: { "retry-after": "90" } });
try {
  const read = mode === "listing" ? fetchListing : guardedFetch;
  const { status } = await read(origin + "/fixture", { timeoutMs: Number(delay) });
  console.log(JSON.stringify({ start, end, status }));
} catch (error) {
  if (error instanceof SourceReadRefusedError && error.status === null) console.log(JSON.stringify({ start, status: "cooldown" }));
  else if (error instanceof Error && /abort|time.?out/i.test(error.name)) console.log(JSON.stringify({ start, status: "timeout" }));
  else throw error;
} finally {
  await agent.close();
}
