import { NextResponse } from "next/server";
import { prisma, checkDatabaseConnection } from "@/backend/prisma";

export async function GET() {
  const dbStatus = await checkDatabaseConnection();
  let tablesReady = false;
  let error = dbStatus.error;

  if (dbStatus.connected) {
    try {
      await prisma.company.findFirst({ select: { id: true } });
      tablesReady = true;
    } catch {
      tablesReady = false;
      error = "Database connected, but required schema tables are not initialized.";
    }
  }

  return NextResponse.json({
    connected: dbStatus.connected,
    tablesReady,
    ...(error ? { error } : {}),
  });
}

