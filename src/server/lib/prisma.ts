import { PrismaClient } from "@prisma/client";
import { env } from "../config/env.js";
import { logger } from "./logger.js";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

if (env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

export async function connectDatabase(): Promise<boolean> {
  if (!env.DATABASE_URL) {
    logger.warn("DATABASE_URL not set — PostgreSQL features disabled");
    return false;
  }
  try {
    await prisma.$connect();
    logger.info("PostgreSQL connected");
    return true;
  } catch (err) {
    logger.error({ err }, "PostgreSQL connection failed");
    return false;
  }
}

export async function disconnectDatabase(): Promise<void> {
  await prisma.$disconnect();
}
