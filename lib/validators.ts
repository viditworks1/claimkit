import {
  Claim,
  Document,
  DocumentCategory,
  ExtractedField,
  ValidationResult,
} from "../types/claim";

// Core documents required for a standard reimbursement claim pack
const REQUIRED_CATEGORIES: {
  category: DocumentCategory;
  ruleId: string;
  label: string;
  reason: string;
}[] = [
  {
    category: "final_bill",
    ruleId: "REQ_DOC_FINAL_BILL",
    label: "Hospital final bill",
    reason: "Required to verify itemized hospitalisation charges.",
  },
  {
    category: "discharge_summary",
    ruleId: "REQ_DOC_DISCHARGE_SUMMARY",
    label: "Discharge summary",
    reason: "Required to confirm admission/discharge dates and diagnosis.",
  },
  {
    category: "payment_receipt",
    ruleId: "REQ_DOC_PAYMENT_RECEIPT",
    label: "Payment receipt",
    reason: "Required as proof that the billed amount was paid.",
  },
];

// Normalize text so casing or extra spaces do not cause false mismatches
function normalizeText(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  return String(value).trim().toLowerCase().replace(/\s+/g, " ");
}

// Parse a numeric amount safely; returns null if missing or non-numeric
function toAmount(value: string | number | null | undefined): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string") {
    // Strip currency symbols (₹, Rs) and commas before parsing
    const cleaned = value.replace(/[₹,\s]|rs\.?/gi, "");
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

// Check whether core required documents exist for a claim
export function checkRequiredDocuments(
  claimId: string,
  uploadedDocs: Document[]
): ValidationResult[] {
  const claimDocs = uploadedDocs.filter((doc) => doc.claimId === claimId);

  return REQUIRED_CATEGORIES.map((req) => {
    const matchingDocs = claimDocs.filter((doc) => doc.category === req.category);

    if (matchingDocs.length === 0) {
      return {
        ruleId: req.ruleId,
        outcome: "missing",
        message: `Missing ${req.label}. ${req.reason}`,
        evidenceDocumentIds: [],
      };
    }

    return {
      ruleId: req.ruleId,
      outcome: "ok",
      message: `${req.label} is present.`,
      evidenceDocumentIds: matchingDocs.map((doc) => doc.id),
    };
  });
}

// Check cross-document and claim consistency for patient name and bill/receipt totals
export function checkClaimConsistency(
  claim: Claim,
  documents: Document[],
  extractedFields: ExtractedField[]
): ValidationResult[] {
  const results: ValidationResult[] = [];

  // Only inspect documents and extracted fields belonging to this claim
  const claimDocIds = new Set(
    documents.filter((d) => d.claimId === claim.id).map((d) => d.id)
  );
  const fields = extractedFields.filter(
    (f) => f.claimId === claim.id && claimDocIds.has(f.documentId)
  );

  // 1. Patient name consistency across extracted fields vs. claim record
  const expectedPatient = normalizeText(claim.patientName);
  const presentPatientFields = fields.filter(
    (f) =>
      f.fieldName === "patient_name" &&
      f.value !== null &&
      normalizeText(f.value).length > 0
  );

  if (presentPatientFields.length === 0) {
    // Mark unverified when no non-empty patient name was extracted
    results.push({
      ruleId: "CONSISTENCY_PATIENT_NAME",
      outcome: "unverified",
      message: "Patient name could not be verified from uploaded documents.",
      evidenceDocumentIds: [],
    });
  } else {
    const mismatched = presentPatientFields.filter(
      (f) => normalizeText(f.value) !== expectedPatient
    );
    if (mismatched.length > 0) {
      // Flag inconsistent only when an extracted non-empty name differs from claim
      results.push({
        ruleId: "CONSISTENCY_PATIENT_NAME",
        outcome: "inconsistent",
        message: `Patient name mismatch against claim ("${claim.patientName}").`,
        evidenceDocumentIds: Array.from(
          new Set(mismatched.map((f) => f.documentId))
        ),
      });
    } else {
      results.push({
        ruleId: "CONSISTENCY_PATIENT_NAME",
        outcome: "ok",
        message: "Patient name matches across extracted documents.",
        evidenceDocumentIds: Array.from(
          new Set(presentPatientFields.map((f) => f.documentId))
        ),
      });
    }
  }

  // 2. Final bill total vs. payment receipt total reconciliation
  const billAmount = toAmount(
    fields.find((f) => f.fieldName === "bill_amount")?.value
  );
  const receiptFields = fields.filter((f) => f.fieldName === "payment_amount");
  const receiptTotal =
    receiptFields.length > 0
      ? receiptFields.reduce((sum, f) => sum + (toAmount(f.value) ?? 0), 0)
      : null;

  if (billAmount === null || receiptTotal === null) {
    // Mark unverified rather than guessing when either amount is missing
    results.push({
      ruleId: "RECONCILE_BILL_RECEIPT",
      outcome: "unverified",
      message:
        "Bill total or payment receipt amount is missing; reconciliation pending.",
      evidenceDocumentIds: Array.from(
        new Set(
          fields
            .filter(
              (f) =>
                f.fieldName === "bill_amount" || f.fieldName === "payment_amount"
            )
            .map((f) => f.documentId)
        )
      ),
    });
  } else if (Math.abs(billAmount - receiptTotal) > 1) {
    // Allow ₹1 tolerance for rounding; flag larger gaps as inconsistent
    results.push({
      ruleId: "RECONCILE_BILL_RECEIPT",
      outcome: "inconsistent",
      message: `Final bill total (${billAmount}) does not match payment receipts total (${receiptTotal}).`,
      evidenceDocumentIds: Array.from(
        new Set(
          fields
            .filter(
              (f) =>
                f.fieldName === "bill_amount" || f.fieldName === "payment_amount"
            )
            .map((f) => f.documentId)
        )
      ),
    });
  } else {
    results.push({
      ruleId: "RECONCILE_BILL_RECEIPT",
      outcome: "ok",
      message: "Final bill total matches payment receipt total.",
      evidenceDocumentIds: Array.from(
        new Set(
          fields
            .filter(
              (f) =>
                f.fieldName === "bill_amount" || f.fieldName === "payment_amount"
            )
            .map((f) => f.documentId)
        )
      ),
    });
  }

  return results;
}