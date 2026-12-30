"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  X,
  Upload,
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle,
  Download,
  RefreshCw,
} from "lucide-react";
import {
  parseExcelFileForPreview,
  executeBatchImport,
  downloadExcelTemplate,
} from "@/frontend/services/excelService";
import { ParsedAssetRow } from "@/shared/excel";
import { EntityBadge } from "@/frontend/components/ui/EntityBadge";
import { useToast } from "@/frontend/components/ui/ToastProvider";

interface ExcelImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

interface PreviewRow extends ParsedAssetRow {
  isDuplicateTag: boolean;
}

interface PreviewState {
  totalRows: number;
  validRows: number;
  invalidRows: number;
  duplicateTagsCount: number;
  preview: PreviewRow[];
  rows: PreviewRow[];
}

export default function ExcelImportModal({
  isOpen,
  onClose,
  onSuccess,
}: ExcelImportModalProps) {
  const toast = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [previewData, setPreviewData] = useState<PreviewState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [importResult, setImportResult] = useState<{
    message: string;
    inserted: number;
    failed: number;
    warnings: string[];
  } | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setFile(null);
      setIsDragging(false);
      setPreviewData(null);
      setError(null);
      setImportResult(null);
      return;
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !loading) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, loading, onClose]);

  if (!isOpen) return null;

  const handleFileChange = async (selectedFile: File) => {
    const ext = selectedFile.name.split(".").pop()?.toLowerCase();
    if (!ext || !["xlsx", "xls", "csv"].includes(ext)) {
      setError("Unsupported file format. Please upload an .xlsx, .xls, or .csv spreadsheet.");
      return;
    }

    setFile(selectedFile);
    setError(null);
    setPreviewData(null);
    setImportResult(null);
    setLoading(true);

    try {
      const parsed = await parseExcelFileForPreview(selectedFile);
      const tagCounts = new Map<string, number>();
      for (const row of parsed.rows) {
        const key = row.assetTag?.trim().toUpperCase();
        if (key) {
          tagCounts.set(key, (tagCounts.get(key) || 0) + 1);
        }
      }

      const enrichedRows: PreviewRow[] = parsed.rows.map((row) => {
        const key = row.assetTag?.trim().toUpperCase();
        return {
          ...row,
          isDuplicateTag: Boolean(key && (tagCounts.get(key) || 0) > 1),
        };
      });

      const duplicateTagsCount = enrichedRows.filter((r) => r.isDuplicateTag).length;

      setPreviewData({
        totalRows: parsed.totalRows,
        validRows: parsed.validRows,
        invalidRows: parsed.invalidRows,
        duplicateTagsCount,
        preview: enrichedRows.slice(0, 50),
        rows: enrichedRows,
      });
    } catch (err: any) {
      setError(err.message || "Failed to parse Excel spreadsheet.");
    } finally {
      setLoading(false);
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const droppedFile = e.dataTransfer.files?.[0];
    if (droppedFile) {
      handleFileChange(droppedFile);
    }
  };

  const handleCommitImport = async () => {
    if (!file || !previewData?.rows) return;
    setLoading(true);
    setError(null);

    try {
      const result = await executeBatchImport(file, previewData.rows);
      if (!result.success) {
        throw new Error(result.errors.join("\n") || "Batch import failed.");
      }

      const message = `Successfully imported ${result.inserted} assets into the database.`;
      setImportResult({
        message,
        inserted: result.inserted,
        failed: result.failed,
        warnings: result.errors,
      });
      toast.success("Batch import completed", `${result.inserted} assets added to inventory.`);
      onSuccess();
    } catch (err: any) {
      const msg = err.message || "Failed to import into database.";
      setError(msg);
      toast.error("Batch import failed", msg);
    } finally {
      setLoading(false);
    }
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  };

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-[#171717]/40 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="importer-modal-title"
    >
      <div className="w-full max-w-[860px] bg-white border border-[#E5E5E5] rounded-lg shadow-xl overflow-hidden my-8 flex flex-col">
        {/* 1. Compact Header */}
        <header className="px-6 py-4 border-b border-[#E5E5E5] bg-white flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-md bg-[#F5E9EC] text-[#5B0017] flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5" strokeWidth={1.75} />
            </div>
            <div className="min-w-0">
              <h2
                id="importer-modal-title"
                className="text-base font-semibold text-[#171717] leading-snug"
              >
                Excel inventory batch importer
              </h2>
              <p className="text-[13px] text-[#525252] truncate">
                Upload a spreadsheet to preview rows and detect duplicate asset tags before importing.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            aria-label="Close modal"
            className="inline-flex items-center justify-center w-8 h-8 rounded-md text-[#737373] hover:bg-[#F5F5F5] hover:text-[#171717] transition-colors shrink-0 disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        {/* Modal Body */}
        <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
          {error && (
            <div
              role="alert"
              className="bg-[#FFEDEB] border border-[#E51227]/30 rounded-md p-3 flex items-start gap-2.5 text-xs text-[#930012]"
            >
              <AlertCircle className="w-4 h-4 shrink-0 text-[#E51227] mt-0.5" />
              <span className="whitespace-pre-line">{error}</span>
            </div>
          )}

          {importResult ? (
            <div className="py-8 text-center space-y-3">
              <div className="w-12 h-12 bg-[#EBF9F4] text-[#097350] rounded-full flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h3 className="text-base font-semibold text-[#171717]">
                Import completed successfully
              </h3>
              <p className="text-[13px] text-[#525252] max-w-md mx-auto">
                {importResult.message}
              </p>
              {importResult.warnings?.length > 0 && (
                <div className="max-w-lg mx-auto p-3 bg-[#FEF3C7] border border-[#B45309]/30 rounded-md text-[#92400E] text-xs text-left whitespace-pre-line">
                  {importResult.warnings.join("\n")}
                </div>
              )}
              <div className="pt-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex items-center justify-center h-9 px-5 bg-[#5B0017] hover:bg-[#881237] text-white text-[13px] font-medium rounded-md transition-colors"
                >
                  Return to inventory
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* 2. Drag-and-Drop Zone + Standard Template Row Directly Below */}
              <div className="flex flex-col gap-3">
                <div
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                  className={`border border-dashed rounded-lg py-6 px-5 flex flex-col items-center justify-center text-center transition-colors cursor-pointer ${
                    isDragging
                      ? "border-[#5B0017] bg-[#F5E9EC]/40"
                      : "border-[#D4D4D4] hover:border-[#5B0017] bg-[#FAFAFA]"
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    id="excelFileInput"
                    accept=".xlsx,.xls,.csv"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleFileChange(f);
                      e.target.value = "";
                    }}
                  />

                  <div className="w-10 h-10 rounded-md bg-white border border-[#E5E5E5] flex items-center justify-center text-[#5B0017] mb-3">
                    <Upload className="w-5 h-5" strokeWidth={1.75} />
                  </div>

                  <p className="text-sm font-semibold text-[#171717]">
                    Click or drag your Excel file here
                  </p>

                  <div className="mt-1.5 flex flex-wrap items-center justify-center gap-1.5 text-[13px] text-[#525252]">
                    <span>
                      Supports <span className="font-mono">.xlsx</span>,{" "}
                      <span className="font-mono">.xls</span>, and{" "}
                      <span className="font-mono">.csv</span>
                    </span>
                    {file && (
                      <>
                        <span className="text-[#737373]">—</span>
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-white border border-[#E5E5E5] font-mono tabular-nums text-xs text-[#171717]">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#097350] shrink-0" />
                          {file.name} ({formatFileSize(file.size)})
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            fileInputRef.current?.click();
                          }}
                          className="ml-1 text-xs font-medium text-[#5B0017] hover:text-[#881237] hover:underline"
                        >
                          Change file
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Standard Excel Template Bar Directly Below Dropzone */}
                <div className="bg-[#F5F5F5] border border-[#E5E5E5] rounded-md px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <FileSpreadsheet className="w-4 h-4 text-[#525252] shrink-0" strokeWidth={1.75} />
                    <span className="text-[13px] font-medium text-[#171717]">
                      Need the required column format?
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={downloadExcelTemplate}
                    className="inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-md bg-white border border-[#E5E5E5] hover:bg-[#F5F5F5] text-[#5B0017] text-[13px] font-medium transition-colors whitespace-nowrap shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download standard Excel template</span>
                  </button>
                </div>
              </div>

              {/* 3. Dry-Run Validation Summary Strip & 4. Preview Table */}
              {previewData && (
                <div className="space-y-4">
                  <div className="bg-white border border-[#E5E5E5] rounded-lg grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#F0F0F0]">
                    <div className="px-4 py-3">
                      <p className="text-xs font-medium text-[#525252]">Total rows found</p>
                      <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-[#171717]">
                        {previewData.totalRows}
                      </p>
                    </div>
                    <div className="px-4 py-3">
                      <p className="text-xs font-medium text-[#525252]">Valid rows</p>
                      <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-[#097350]">
                        {previewData.validRows}
                      </p>
                    </div>
                    <div className="px-4 py-3">
                      <p className="text-xs font-medium text-[#525252]">Duplicate tags flagged</p>
                      <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-[#B45309]">
                        {previewData.duplicateTagsCount}
                      </p>
                    </div>
                    <div className="px-4 py-3">
                      <p className="text-xs font-medium text-[#525252]">Invalid rows</p>
                      <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-[#E51227]">
                        {previewData.invalidRows}
                      </p>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-3 mb-2.5">
                      <h3 className="text-sm font-semibold text-[#171717]">
                        Parsed rows preview
                      </h3>
                      <span className="text-xs font-mono tabular-nums text-[#525252]">
                        Showing {previewData.preview.length} of {previewData.totalRows} rows
                      </span>
                    </div>

                    <div className="border border-[#E5E5E5] rounded-lg overflow-hidden bg-white">
                      <div className="overflow-x-auto max-h-60">
                        <table className="w-full text-left border-collapse">
                          <thead className="bg-[#F5F5F5] border-b border-[#E5E5E5] sticky top-0 z-10">
                            <tr>
                              <th className="px-2.5 py-2 text-xs font-medium text-[#525252] whitespace-nowrap">
                                Row
                              </th>
                              <th className="px-2.5 py-2 text-xs font-medium text-[#525252] whitespace-nowrap">
                                Asset tag
                              </th>
                              <th className="px-2.5 py-2 text-xs font-medium text-[#525252] whitespace-nowrap">
                                Device name
                              </th>
                              <th className="px-2.5 py-2 text-xs font-medium text-[#525252] whitespace-nowrap">
                                Entity
                              </th>
                              <th className="px-2.5 py-2 text-xs font-medium text-[#525252] whitespace-nowrap">
                                Specs
                              </th>
                              <th className="px-2.5 py-2 text-xs font-medium text-[#525252] whitespace-nowrap">
                                Serial no.
                              </th>
                              <th className="px-2.5 py-2 text-xs font-medium text-[#525252] whitespace-nowrap">
                                Employee
                              </th>
                              <th className="px-2.5 py-2 text-xs font-medium text-[#525252] whitespace-nowrap">
                                Status
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#F0F0F0]">
                            {previewData.preview.map((r) => (
                              <tr
                                key={r.rowNumber}
                                className={
                                  !r.isValid
                                    ? "bg-[#FFEDEB]/40"
                                    : r.isDuplicateTag
                                      ? "bg-[#FEF3C7]/40"
                                      : "hover:bg-[#F5F5F5]/60"
                                }
                              >
                                <td className="px-2.5 py-2.5 text-xs font-mono tabular-nums text-[#737373] whitespace-nowrap">
                                  {String(r.rowNumber).padStart(2, "0")}
                                </td>
                                <td className="px-2.5 py-2.5 whitespace-nowrap">
                                  <div className="inline-flex items-center gap-1.5">
                                    <span className="text-xs font-mono font-semibold tabular-nums text-[#171717]">
                                      {r.assetTag || "—"}
                                    </span>
                                    {r.isDuplicateTag && (
                                      <span className="px-1.5 py-0.5 rounded bg-[#FEF3C7] text-[#92400E] text-[11px] font-medium">
                                        Duplicate
                                      </span>
                                    )}
                                  </div>
                                </td>
                                <td className="px-2.5 py-2.5 text-xs font-medium text-[#171717] whitespace-nowrap max-w-[180px] truncate">
                                  {r.assetName || "—"}
                                </td>
                                <td className="px-2.5 py-2.5 whitespace-nowrap">
                                  <EntityBadge code={r.companyCode} size="xs" />
                                </td>
                                <td className="px-2.5 py-2.5 text-xs text-[#525252] whitespace-nowrap">
                                  {r.cpu} / {r.ram}
                                </td>
                                <td className="px-2.5 py-2.5 text-xs font-mono tabular-nums text-[#525252] whitespace-nowrap">
                                  {r.serialNumber || "—"}
                                </td>
                                <td className="px-2.5 py-2.5 text-xs text-[#171717] whitespace-nowrap">
                                  {r.employeeName || (
                                    <span className="text-[#737373]">Unassigned</span>
                                  )}
                                </td>
                                <td className="px-2.5 py-2.5 whitespace-nowrap">
                                  {!r.isValid ? (
                                    <span
                                      title={r.errors.join(", ")}
                                      className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#FFEDEB] text-[#930012] text-xs font-medium"
                                    >
                                      Invalid
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#EBF9F4] text-[#097350] text-xs font-medium">
                                      Valid
                                    </span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* 5. Sticky Footer */}
        {!importResult && (
          <footer className="px-6 py-4 border-t border-[#F0F0F0] bg-white flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="inline-flex items-center justify-center h-9 px-4 rounded-md bg-white text-[#171717] border border-[#E5E5E5] hover:bg-[#F5F5F5] text-[13px] font-medium transition-colors disabled:opacity-50"
            >
              Cancel
            </button>

            {previewData && (
              <button
                type="button"
                onClick={handleCommitImport}
                disabled={loading || previewData.validRows === 0}
                className="inline-flex items-center justify-center gap-1.5 h-9 px-4 rounded-md bg-[#5B0017] hover:bg-[#881237] text-white text-[13px] font-medium transition-colors disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
                <span>
                  {loading
                    ? "Writing to database..."
                    : `Import ${previewData.validRows} assets`}
                </span>
              </button>
            )}
          </footer>
        )}
      </div>
    </div>
  );
}
