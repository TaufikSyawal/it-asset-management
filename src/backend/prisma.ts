import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;

/**
 * Diagnostic utility to test PostgreSQL connectivity
 */
export async function checkDatabaseConnection(): Promise<{
  connected: boolean;
  error?: string;
}> {
  try {
    // Quick query to verify database response
    await prisma.$queryRaw`SELECT 1`;
    return { connected: true };
  } catch (err: any) {
    const rawUrl = process.env.DATABASE_URL || "";
    let _maskedUrl = "[redacted]";
    try {
      if (rawUrl) {
        const parsed = new URL(rawUrl);
        if (parsed.password) parsed.password = "*****";
        _maskedUrl = parsed.toString();
      }
    } catch {
      _maskedUrl = "[redacted]";
    }

    return {
      connected: false,
      error: "Could not connect to PostgreSQL database.",
    };
  }
}

