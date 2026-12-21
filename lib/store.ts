import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { drizzle } from "drizzle-orm/node-postgres";
import { eq } from "drizzle-orm";
import { Pool } from "pg";
import { restaurantService } from "./database-schema.ts";
import { initialService, type Service } from "./service.ts";

export type Member = { token: string; visitId: string; id: string; tableId: string };
export type StoredService = Service & { members?: Member[] };
export const pool = process.env.DATABASE_URL ? new Pool({ connectionString: process.env.DATABASE_URL, max: 8 }) : null;
export const demo = process.env.NODE_ENV !== "production" && !pool && process.env.RESTRO_DEMO !== "0";
const database = pool ? drizzle(pool) : null;
const location = resolve(process.cwd(), ".restroqr", process.env.RESTROQR_TEST === "1" ? "test-service.json" : "service.json");
const shared = globalThis as typeof globalThis & { restroqrWriteQueue?: Promise<unknown> };

async function readLocal(): Promise<StoredService> {
  try {
    return JSON.parse(await readFile(location, "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    return initialService();
  }
}

export async function readService(): Promise<StoredService> {
  if (!database) {
    if (!demo) throw new Error("Set DATABASE_URL to run restroQR outside local demo mode.");
    return readLocal();
  }
  const [saved] = await database.select().from(restaurantService).where(eq(restaurantService.id, "main"));
  return saved?.state ?? initialService();
}

export async function mutate<T>(operation: (state: StoredService) => T | Promise<T>): Promise<T> {
  if (database) {
    return database.transaction(async (tx) => {
      await tx.insert(restaurantService).values({ id: "main", state: initialService() }).onConflictDoNothing();
      const [saved] = await tx.select().from(restaurantService).where(eq(restaurantService.id, "main")).for("update");
      const state = saved.state;
      const result = await operation(state);
      await tx.update(restaurantService).set({ state }).where(eq(restaurantService.id, "main"));
      return result;
    });
  }
  if (!demo) throw new Error("Set DATABASE_URL to run restroQR outside local demo mode.");
  const work = (shared.restroqrWriteQueue ?? Promise.resolve()).then(async () => {
    const state = await readLocal();
    const result = await operation(state);
    await mkdir(dirname(location), { recursive: true });
    await writeFile(location + ".tmp", JSON.stringify(state), "utf8");
    await rename(location + ".tmp", location);
    return result;
  });
  shared.restroqrWriteQueue = work.catch(() => undefined);
  return work;
}
