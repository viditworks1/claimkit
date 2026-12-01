"use client";

import { useEffect, useState } from "react";
import type { ClaimEvaluationOutput, DocumentTextInput } from "@/lib/claimRunner";
import type { Claim, ExtractedField } from "@/types/claim";

type ScenarioId = "missing_receipt" | "matched_receipt" | "mismatched_receipt";

const BASE_CLAIM: Claim = {
  id: "claim_001",
  insurerName: "Star Health",
  policyholderName: "Rajesh Verma",
  patientName: "Rajesh Verma",
  admissionDate: "2026-10-12",
  dischargeDate: "2026-10-16",
  claimType: "reimbursement",
};

const BASE_DOCS: DocumentTextInput[] = [
  {
    document: {
      id: "doc_bill_01",
      claimId: "claim_001",
      fileName: "final_hospital_bill.pdf",
      mimeType: "application/pdf",
      category: "final_bill",
      status: "extracted",
    },
    text: "FINAL BILL Invoice No: INV-2026-409 Patient: Rajesh Verma Net Payable: Rs. 64,500",
    pageNumber: 1,
  },
  {
    document: {
      id: "doc_discharge_01",
      claimId: "claim_001",
      fileName: "discharge_summary.pdf",
      mimeType: "application/pdf",
      category: "discharge_summary",
      status: "extracted",
    },
    text: "DISCHARGE SUMMARY Patient Name: Rajesh Verma Admitted: 12-10-2026 Discharged: 16-10-2026",
    pageNumber: 1,
  },
];

// Build editable document inputs for each scenario
function buildScenarioInputs(scenario: ScenarioId): DocumentTextInput[] {
  if (scenario === "missing_receipt") {
    return BASE_DOCS.map((item) => ({
      ...item,
      document: { ...item.document },
    }));
  }

  const paidAmount = scenario === "matched_receipt" ? "64,500" : "50,000";
  const receiptDoc: DocumentTextInput = {
    document: {
      id: "doc_receipt_01",
      claimId: "claim_001",
      fileName: "payment_receipt.pdf",
      mimeType: "application/pdf",
      category: "payment_receipt",
      status: "extracted",
    },
    text: `PAYMENT RECEIPT Receipt No: RCP-2026-882 Patient: Rajesh Verma Amount Paid: Rs. ${paidAmount}`,
    pageNumber: 1,
  };

  return [
    ...BASE_DOCS.map((item) => ({
      ...item,
      document: { ...item.document },
    })),
    receiptDoc,
  ];
}

export default function HomePage() {
  const [scenario, setScenario] = useState<ScenarioId>("missing_receipt");
  const [docInputs, setDocInputs] = useState<DocumentTextInput[]>(() =>
    buildScenarioInputs("missing_receipt")
  );
  const [loading, setLoading] = useState(false);
  const [evaluation, setEvaluation] = useState<ClaimEvaluationOutput | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Sync editable document text whenever scenario changes
  useEffect(() => {
    setDocInputs(buildScenarioInputs(scenario));
    setEvaluation(null);
    setError(null);
    setCopied(false);
  }, [scenario]);

  // Update raw text for a specific document in state
  function handleDocTextChange(docId: string, nextText: string) {
    setDocInputs((prev) =>
      prev.map((entry) =>
        entry.document.id === docId ? { ...entry, text: nextText } : entry
      )
    );
  }

  // Toggle human review confirmation status on an extracted field
  function handleToggleFieldReview(fieldId: string) {
    setEvaluation((prev) => {
      if (!prev) return prev;
      const updatedFields: ExtractedField[] = prev.extractedFields.map((field) =>
        field.id === fieldId
          ? {
              ...field,
              reviewStatus:
                field.reviewStatus === "confirmed" ? "unreviewed" : "confirmed",
            }
          : field
      );
      return { ...prev, extractedFields: updatedFields };
    });
  }

  // Send current claim and editable document texts to POST /api/claims/evaluate
  async function handleStartNewClaim() {
    setLoading(true);
    setError(null);
    setCopied(false);

    try {
      const response = await fetch("/api/claims/evaluate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          claim: BASE_CLAIM,
          inputs: docInputs,
        }),
      });

      if (!response.ok) {
        throw new Error(`Request failed with status ${response.status}`);
      }

      const data: ClaimEvaluationOutput = await response.json();
      setEvaluation(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to evaluate claim");
    } finally {
      setLoading(false);
    }
  }

  // Copy assembled submission pack JSON to clipboard
  async function handleCopyPackJson() {
    if (!evaluation) return;
    const packPayload = {
      exportedAt: new Date().toISOString(),
      claim: BASE_CLAIM,
      documents: docInputs.map((d) => d.document),
      ...evaluation,
    };

    try {
      await navigator.clipboard.writeText(JSON.stringify(packPayload, null, 2));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Clipboard copy failed in browser context");
    }
  }

  const confirmedCount =
    evaluation?.extractedFields.filter((f) => f.reviewStatus === "confirmed")
      .length ?? 0;

  return (
    <main className="min-h-screen p-8 max-w-3xl mx-auto">
      <h1 className="text-3xl font-bold">ClaimKit</h1>
      <p className="mt-2 text-gray-600">
        Turn scattered hospital and insurance documents into an organised,
        human-reviewed reimbursement submission pack.
      </p>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <label htmlFor="scenario-select" className="text-sm font-medium">
          Test scenario:
        </label>
        <select
          id="scenario-select"
          value={scenario}
          onChange={(e) => setScenario(e.target.value as ScenarioId)}
          className="border rounded px-3 py-1.5 text-sm"
        >
          <option value="missing_receipt">1. Missing payment receipt</option>
          <option value="matched_receipt">2. Receipt matches bill (Rs. 64,500)</option>
          <option value="mismatched_receipt">3. Receipt mismatches bill (Rs. 50,000)</option>
        </select>

        <button
          type="button"
          onClick={handleStartNewClaim}
          disabled={loading}
          className="px-4 py-2 bg-black text-white rounded cursor-pointer disabled:opacity-50"
        >
          {loading ? "Evaluating Claim..." : "Start a New Claim"}
        </button>
      </div>

      {/* Editable document text inputs so you can test custom wording directly */}
      <section className="mt-6 space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">
          Document Text Inputs
        </h2>
        {docInputs.map((item) => (
          <div key={item.document.id} className="border rounded p-3 space-y-1.5">
            <div className="flex items-center justify-between text-xs text-gray-600">
              <span className="font-medium text-gray-900">
                {item.document.fileName}
              </span>
              <span>
                {item.document.category} ({item.document.id})
              </span>
            </div>
            <textarea
              rows={2}
              value={item.text}
              onChange={(e) => handleDocTextChange(item.document.id, e.target.value)}
              className="w-full border rounded px-2.5 py-1.5 text-sm font-mono"
            />
          </div>
        ))}
      </section>

      {error && (
        <p className="mt-4 text-sm text-red-600">Error: {error}</p>
      )}

      {evaluation && (
        <section className="mt-8 border rounded p-4 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">
              Claim Summary ({evaluation.summary.claimId})
            </h2>
            <span className="text-sm font-medium px-2 py-1 border rounded">
              Status: {evaluation.summary.status}
            </span>
          </div>

          <p className="text-sm text-gray-700">
            Patient: <strong>{evaluation.summary.patientName}</strong> | Insurer:{" "}
            <strong>{evaluation.summary.insurerName}</strong> | Docs:{" "}
            <strong>{evaluation.summary.totalDocuments}</strong> | AI Escalations:{" "}
            <strong>{evaluation.escalatedCount}</strong> | Reviewed:{" "}
            <strong>
              {confirmedCount}/{evaluation.extractedFields.length}
            </strong>
          </p>

          <div>
            <h3 className="text-sm font-semibold">Validation Checks</h3>
            <ul className="mt-2 space-y-1 text-sm">
              {evaluation.validations.map((item) => (
                <li key={`${item.ruleId}-${item.message}`}>
                  <strong>[{item.outcome.toUpperCase()}]</strong> {item.ruleId}:{" "}
                  {item.message}
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold">Extracted Fields</h3>
            <ul className="mt-2 space-y-2 text-sm">
              {evaluation.extractedFields.map((field) => {
                const isConfirmed = field.reviewStatus === "confirmed";
                return (
                  <li
                    key={field.id}
                    className="flex items-center justify-between gap-2 border-b pb-1.5"
                  >
                    <div>
                      <strong>{field.fieldName}:</strong>{" "}
                      {field.value === null ? "(not found)" : String(field.value)}{" "}
                      <span className="text-gray-500">
                        (confidence: {field.confidence}, doc: {field.documentId})
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleFieldReview(field.id)}
                      className="text-xs px-2.5 py-1 border rounded cursor-pointer shrink-0"
                    >
                      {isConfirmed ? "Confirmed" : "Confirm"}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="pt-2 border-t flex items-center justify-between">
            <span className="text-xs text-gray-600">
              Export assembled pack payload including current review statuses
            </span>
            <button
              type="button"
              onClick={handleCopyPackJson}
              className="text-xs px-3 py-1.5 border rounded cursor-pointer"
            >
              {copied ? "Copied JSON" : "Copy Pack JSON"}
            </button>
          </div>
        </section>
      )}
    </main>
  );
}