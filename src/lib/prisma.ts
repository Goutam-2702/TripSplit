import { PrismaClient } from "@prisma/client";
import { PGlite } from "@electric-sql/pglite";
import { PrismaPGlite } from "pglite-prisma-adapter";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

function createPrismaClient(): PrismaClient {
  const dbUrl = process.env.DATABASE_URL ?? "pglite://.pglite-data";

  if (dbUrl.startsWith("pglite://")) {
    const relDir = dbUrl.replace("pglite://", "") || ".pglite-data";
    const dataDir =
      relDir === ":memory:"
        ? undefined
        : process.env.VERCEL
          ? path.join(os.tmpdir(), "tripsplit-pglite")
          : path.resolve(process.cwd(), relDir);

    if (dataDir) {
      fs.mkdirSync(dataDir, { recursive: true });
    }

    const pg = new PGlite(dataDir);

    const initPromise = (async () => {
      await pg.waitReady;
      const check = await pg.query<{ exists: string | null }>(
        `SELECT to_regclass('public."User"') AS exists;`
      );
      if (!check.rows[0]?.exists) {
        const migrationPath = path.resolve(
          process.cwd(),
          "prisma/migrations/0001_init/migration.sql"
        );
        if (fs.existsSync(migrationPath)) {
          const sql = fs
            .readFileSync(migrationPath, "utf8")
            .replace(/^\uFEFF/, "");
          await pg.exec(sql);
        }
      }
    })();

    const baseFactory = new PrismaPGlite(pg);
    const readyFactory = {
      provider: "postgres" as const,
      adapterName: baseFactory.adapterName,
      async connect() {
        await initPromise;
        return baseFactory.connect();
      },
      async connectToShadowDb() {
        await initPromise;
        return baseFactory.connectToShadowDb();
      },
    };

    return new PrismaClient({
      adapter: readyFactory,
      log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
    });
  }

  return new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });
}

function getPrismaClient(): PrismaClient {
  if (!globalForPrisma.prisma) {
    globalForPrisma.prisma = createPrismaClient();
  }
  return globalForPrisma.prisma;
}

// Lazy proxy defers PGlite initialization until runtime queries execute,
// preventing parallel Next.js build workers from locking .pglite-data.
export const prisma: PrismaClient = new Proxy({} as PrismaClient, {
  get(_target, prop) {
    const client = getPrismaClient();
    const value = Reflect.get(client, prop, client);
    return typeof value === "function" ? value.bind(client) : value;
  },
});
