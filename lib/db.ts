import "server-only";

import { PrismaClient } from "@prisma/client";

/** One Prisma client per server process (dev hot reload would otherwise open new pools). */
const g = globalThis as unknown as { __deedPrisma?: PrismaClient };

export const db = g.__deedPrisma ?? new PrismaClient({ log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"] });
if (process.env.NODE_ENV !== "production") g.__deedPrisma = db;
