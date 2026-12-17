// Software Factory backend: two read-only RPCs over BB's own data.
//
//   overview  every thread that is working now or linked to an in-progress task
//   floor     one thread's board: its agents, workflows and linked tasks
//
// Nothing runs in the background and nothing is written. Data is read when a
// view asks, then shared between open views for 1.5 seconds.
import { defineRpcContract, experimental_PluginRpcRefusal, type BbPluginApi } from "@get-bb/plugin-sdk";
import { z } from "zod";
import { SharedReads } from "./backend/cache.ts";
import { floorInput, floorSchema, overviewSchema, type Floor, type Machine, type Overview } from "./backend/schemas.ts";
import { createSource, type Source } from "./backend/source.ts";
import { stamp, tidy } from "./backend/text.ts";

export const rpcContract = defineRpcContract({
  overview: {
    experimental_description: "Read-only. Threads working now or linked to in-progress tasks, with their agents, machines and tasks.",
    input: z.null(), output: overviewSchema,
  },
  floor: {
    experimental_description: "Read-only. One thread's board: its agents, workflow runs and linked tasks.",
    input: floorInput, output: floorSchema,
  },
});

const SHARE_MS = 1_500;
const MACHINES_TIMEOUT_MS = 1_500;

export default function plugin(bb: BbPluginApi) {
  const stop = new AbortController();
  let source: Source | undefined;
  const machines = new SharedReads<Machine[] | null>(SHARE_MS, 1);
  const overviews = new SharedReads<Overview>(SHARE_MS, 1);
  const floors = new SharedReads<Floor | null>(SHARE_MS, 24);

  bb.onDispose(() => {
    stop.abort();
    for (const reads of [machines, overviews, floors]) reads.clear();
    source?.close();
  });

  /** BB's own view of which machines are connected, or null if it cannot say. */
  const liveMachines = () => machines.get("machines", async () => {
    try {
      const hosts = await bb.sdk.hosts.list({ signal: AbortSignal.any([stop.signal, AbortSignal.timeout(MACHINES_TIMEOUT_MS)]) });
      return hosts.filter((host) => host.lifecycle?.phase !== "destroyed").map((host) => ({
        id: host.id, name: tidy(host.name, 80) || host.id, online: host.status === "connected", lastSeen: stamp(host.lastSeenAt),
      }));
    } catch {
      return null;
    }
  });

  async function read<T>(build: (source: Source, live: Machine[] | null) => T): Promise<T> {
    const live = await liveMachines();
    if (stop.signal.aborted) throw new Error("Software Factory is stopped.");
    source ??= createSource(bb.server.experimental_dataDir, (problem) => bb.log.warn(problem));
    try {
      return build(source, live);
    } catch (error) {
      // The detail goes to the plugin log. Callers get a plain sentence.
      bb.log.warn(`BB data could not be read: ${error instanceof Error ? error.message : "unknown error"}`);
      throw new Error("BB data could not be read. See the Software Factory plugin log.");
    }
  }

  bb.rpc.register(rpcContract, {
    overview: () => overviews.get("overview", () => read((data, live) => data.overview(live))),
    async floor({ threadId }) {
      const floor = await floors.get(threadId, () => read((data, live) => data.floor(threadId, live)));
      if (!floor) throw new experimental_PluginRpcRefusal({ code: "not_found", message: "This thread is not available in BB." });
      return floor;
    },
  });
}
