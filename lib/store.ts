import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { supabaseAdmin } from "./supabase-admin.ts";
import { commitAgainstRevision, type RevisionStore } from "./revisions.ts";
import { initialService, type Service } from "./service.ts";

export type Member = { token: string; visitId: string; id: string; tableId: string };
export type StoredService = Service & { members?: Member[] };
export const demo = process.env.NODE_ENV !== "production" && !supabaseAdmin && process.env.RESTRO_DEMO !== "0";
const location = resolve(process.cwd(), ".restroqr", process.env.RESTROQR_TEST === "1" ? "supabase-test-service.json" : "supabase-demo-service.json");
const shared = globalThis as typeof globalThis & { restroqrWriteQueue?: Promise<unknown> };

const table = "restroqr_service_v1";

function emptyRestaurant(): StoredService {
  const state = initialService();
  return { ...state, tables: [], menu: [], spare: 0 };
}

const remote: RevisionStore<StoredService> = {
  async read() {
    if (!supabaseAdmin) throw new Error("Configure SUPABASE_SECRET_KEY to run restroQR in production.");
    const { data, error } = await supabaseAdmin.from(table).select("revision,state").eq("id", "main").maybeSingle();
    if (error) throw new Error("Supabase service read failed (" + error.code + ").");
    return data ? { revision: data.revision as string, state: data.state as StoredService } : { revision: null, state: emptyRestaurant() };
  },
  async write(previous, state) {
    if (!supabaseAdmin) throw new Error("Supabase storage is unavailable.");
    const revision = randomUUID();
    const target = supabaseAdmin.from(table);
    const change = previous
      ? target.update({ revision, state }).eq("id", "main").eq("revision", previous)
      : target.upsert({ id: "main", revision, state }, { onConflict: "id", ignoreDuplicates: true });
    const { data, error } = await change.select("revision").maybeSingle();
    if (error) throw new Error("Supabase service write failed (" + error.code + ").");
    return data?.revision === revision;
  },
};

async function readLocal(): Promise<StoredService> {
  try {
    return JSON.parse(await readFile(location, "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    return initialService();
  }
}

export async function readService(): Promise<StoredService> {
  return demo ? readLocal() : (await remote.read()).state;
}

export async function mutate<T>(operation: (state: StoredService) => T): Promise<T> {
  if (!demo) return commitAgainstRevision(remote, operation);
  const work = (shared.restroqrWriteQueue ?? Promise.resolve()).then(async () => {
    const state = await readLocal();
    const result = operation(state);
    await mkdir(dirname(location), { recursive: true });
    await writeFile(location + ".tmp", JSON.stringify(state), "utf8");
    await rename(location + ".tmp", location);
    return result;
  });
  shared.restroqrWriteQueue = work.catch(() => undefined);
  return work;
}
