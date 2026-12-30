import type { Prisma } from "@prisma/client";

/** Serialize active-serial checks across Prisma create, edit, and import transactions. */
export async function lockAssetSerial(tx: Prisma.TransactionClient, serialNumber: string): Promise<void> {
  const normalizedSerial = serialNumber.trim().toLowerCase();
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${normalizedSerial}, 0))`;
}
