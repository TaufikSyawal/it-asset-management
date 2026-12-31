import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

function norm(value: string | null | undefined): string {
  return (value ?? "").trim().toLowerCase();
}

function scoreAssetKeeper(asset: {
  id: string;
  qrCodeToken: string | null;
  createdAt: Date;
  _count: {
    photos: number;
    stockOpnameItems: number;
  };
}): [number, number, number, string] {
  const linkedCount = asset._count.photos + asset._count.stockOpnameItems;
  const isSeedToken = asset.qrCodeToken?.startsWith("QR-SEED-") ? 1 : 0;
  return [linkedCount, isSeedToken, -asset.createdAt.getTime(), asset.id];
}

function compareKeeperDesc(
  a: Parameters<typeof scoreAssetKeeper>[0],
  b: Parameters<typeof scoreAssetKeeper>[0]
): number {
  const sa = scoreAssetKeeper(a);
  const sb = scoreAssetKeeper(b);
  if (sa[0] !== sb[0]) return sb[0] - sa[0]; // Most linked photos/audit items first
  if (sa[1] !== sb[1]) return sb[1] - sa[1]; // Deterministic QR-SEED-* token preferred
  if (sa[2] !== sb[2]) return sb[2] - sa[2]; // Earliest createdAt first
  return sa[3].localeCompare(sb[3]);
}

function canonicalChanges(changes: unknown): string {
  if (changes === null || changes === undefined) return "";
  if (typeof changes !== "object" || Array.isArray(changes)) {
    return JSON.stringify(changes);
  }
  const sorted: Record<string, unknown> = {};
  for (const k of Object.keys(changes as Record<string, unknown>).sort()) {
    sorted[k] = (changes as Record<string, unknown>)[k];
  }
  return JSON.stringify(sorted);
}

async function main() {
  const apply = process.argv.includes("--apply");
  console.log(
    apply
      ? "MODE: APPLY (will delete redundant rows inside a PostgreSQL transaction)"
      : "MODE: DRY-RUN (read-only preview; pass --apply to execute deletions)"
  );

  // 1. Detect exact duplicate non-archived assets
  const assets = await prisma.asset.findMany({
    where: { isArchived: false },
    select: {
      id: true,
      companyId: true,
      assetTag: true,
      assetName: true,
      model: true,
      serialNumber: true,
      qrCodeToken: true,
      isDuplicateTag: true,
      createdAt: true,
      _count: {
        select: {
          photos: true,
          stockOpnameItems: true,
          assignments: true,
          historyLogs: true,
        },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  const assetGroups = new Map<string, typeof assets>();
  for (const asset of assets) {
    // Never collapse distinct physical units that lack a real serial number
    const normalizedSerial = norm(asset.serialNumber);
    if (!normalizedSerial) continue;
    const key = [
      asset.companyId,
      norm(asset.assetTag),
      norm(asset.assetName),
      norm(asset.model),
      normalizedSerial,
    ].join("|");
    const group = assetGroups.get(key) ?? [];
    group.push(asset);
    assetGroups.set(key, group);
  }

  const assetIdsToDelete: string[] = [];
  const redundantToKeeper = new Map<string, string>();
  const deleteAssetIdSet = new Set<string>();

  console.log("\n--- Duplicate Asset Groups ---");
  let duplicateGroupCount = 0;
  for (const group of Array.from(assetGroups.values())) {
    if (group.length <= 1) continue;
    duplicateGroupCount++;
    const sorted = [...group].sort(compareKeeperDesc);
    const keeper = sorted[0];
    const redundant = sorted.slice(1);
    for (const r of redundant) {
      assetIdsToDelete.push(r.id);
      redundantToKeeper.set(r.id, keeper.id);
      deleteAssetIdSet.add(r.id);
    }
    console.log(
      `[KEEP] ${keeper.assetTag} | ${keeper.assetName} | id=${keeper.id} (token=${keeper.qrCodeToken ?? "none"})`
    );
    for (const r of redundant) {
      console.log(
        `  [DEL] id=${r.id} (token=${r.qrCodeToken ?? "none"}, photos=${r._count.photos}, opname=${r._count.stockOpnameItems})`
      );
    }
  }
  if (duplicateGroupCount === 0) {
    console.log("None found.");
  }

  // Informational check: distinct hardware sharing the same assetTag (case-insensitive)
  const keptAssets = assets.filter((a) => !deleteAssetIdSet.has(a.id));
  const tagMap = new Map<string, typeof keptAssets>();
  for (const a of keptAssets) {
    const normTag = norm(a.assetTag);
    const list = tagMap.get(normTag) ?? [];
    list.push(a);
    tagMap.set(normTag, list);
  }
  const sharedTags = Array.from(tagMap.entries()).filter(([, list]) => list.length > 1);
  if (sharedTags.length > 0) {
    console.log("\n--- Info: Distinct Assets Sharing Same Asset Tag (NOT deleted) ---");
    for (const [tag, list] of sharedTags) {
      console.log(`  ${tag}: ${list.map((a) => `${a.assetName} (${a.model})`).join("  vs  ")}`);
    }
  }

  // 2. Detect redundant AssetHistory rows on kept assets (exact timestamp & changes diff required)
  const keptAssetIds = keptAssets.map((a) => a.id);
  const histories = await prisma.assetHistory.findMany({
    where: { assetId: { in: keptAssetIds } },
    select: {
      id: true,
      assetId: true,
      action: true,
      changes: true,
      performedBy: true,
      notes: true,
      createdAt: true,
    },
    orderBy: { createdAt: "asc" },
  });

  const seenHistory = new Set<string>();
  const historyIdsToDelete: string[] = [];
  for (const h of histories) {
    const key = [
      h.assetId,
      h.action,
      canonicalChanges(h.changes),
      norm(h.performedBy),
      norm(h.notes),
      h.createdAt.toISOString(),
    ].join("|");
    if (seenHistory.has(key)) {
      historyIdsToDelete.push(h.id);
    } else {
      seenHistory.add(key);
    }
  }

  // 3. Detect redundant AssetAssignment rows on kept assets (preserve active/distinct lifecycle events)
  const assignments = await prisma.assetAssignment.findMany({
    where: { assetId: { in: keptAssetIds } },
    select: {
      id: true,
      assetId: true,
      employeeId: true,
      actionType: true,
      conditionAtAction: true,
      performedBy: true,
      handoverDocRef: true,
      notes: true,
      assignedAt: true,
      returnedAt: true,
    },
    orderBy: [{ returnedAt: "desc" }, { assignedAt: "desc" }],
  });

  const seenAssignment = new Set<string>();
  const assignmentIdsToDelete: string[] = [];
  for (const asg of assignments) {
    const key = [
      asg.assetId,
      asg.employeeId ?? "",
      asg.actionType,
      asg.conditionAtAction,
      norm(asg.performedBy),
      norm(asg.handoverDocRef),
      norm(asg.notes),
      asg.assignedAt.toISOString(),
      asg.returnedAt ? asg.returnedAt.toISOString() : "ACTIVE",
    ].join("|");
    if (seenAssignment.has(key)) {
      assignmentIdsToDelete.push(asg.id);
    } else {
      seenAssignment.add(key);
    }
  }

  console.log("\n--- Summary ---");
  console.log(`Redundant assets to delete:      ${assetIdsToDelete.length}`);
  console.log(`Redundant assignments to delete: ${assignmentIdsToDelete.length}`);
  console.log(`Redundant histories to delete:   ${historyIdsToDelete.length}`);

  if (!apply) {
    console.log("\nDry-run complete. No rows were modified.");
    console.log("Review the output above, then run with --apply to delete redundant rows.");
    return;
  }

  await prisma.$transaction(async (tx) => {
    if (assignmentIdsToDelete.length > 0) {
      await tx.assetAssignment.deleteMany({
        where: { id: { in: assignmentIdsToDelete } },
      });
    }
    if (historyIdsToDelete.length > 0) {
      await tx.assetHistory.deleteMany({
        where: { id: { in: historyIdsToDelete } },
      });
    }
    if (assetIdsToDelete.length > 0) {
      // Re-parent linked photos, assignments, histories, and opname items to keeper before deleting
      for (const [redundantId, keeperId] of Array.from(redundantToKeeper.entries())) {
        await tx.assetPhoto.updateMany({
          where: { assetId: redundantId },
          data: { assetId: keeperId, isPrimary: false },
        });
        await tx.assetAssignment.updateMany({
          where: { assetId: redundantId },
          data: { assetId: keeperId },
        });
        await tx.assetHistory.updateMany({
          where: { assetId: redundantId },
          data: { assetId: keeperId },
        });
        const opnameItems = await tx.stockOpnameItem.findMany({
          where: { assetId: redundantId },
          select: { id: true, sessionId: true },
        });
        for (const item of opnameItems) {
          const keeperItem = await tx.stockOpnameItem.findUnique({
            where: { sessionId_assetId: { sessionId: item.sessionId, assetId: keeperId } },
            select: { id: true },
          });
          if (!keeperItem) {
            await tx.stockOpnameItem.update({
              where: { id: item.id },
              data: { assetId: keeperId },
            });
          } else {
            await tx.stockOpnameItem.delete({ where: { id: item.id } });
          }
        }
      }

      await tx.asset.deleteMany({
        where: { id: { in: assetIdsToDelete } },
      });
    }

    // Recompute isDuplicateTag accurately on remaining non-archived assets (case-insensitive)
    const duplicateTagSet = new Set(sharedTags.map(([tag]) => tag));
    const toFlagTrue = keptAssets
      .filter((a) => duplicateTagSet.has(norm(a.assetTag)) && !a.isDuplicateTag)
      .map((a) => a.id);
    const toFlagFalse = keptAssets
      .filter((a) => !duplicateTagSet.has(norm(a.assetTag)) && a.isDuplicateTag)
      .map((a) => a.id);

    if (toFlagTrue.length > 0) {
      await tx.asset.updateMany({
        where: { id: { in: toFlagTrue } },
        data: { isDuplicateTag: true },
      });
    }
    if (toFlagFalse.length > 0) {
      await tx.asset.updateMany({
        where: { id: { in: toFlagFalse } },
        data: { isDuplicateTag: false },
      });
    }
  });

  console.log("\nDeduplication applied and isDuplicateTag flags reconciled.");
}

main()
  .catch((err) => {
    console.error("Deduplication failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
