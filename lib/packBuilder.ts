import { Claim, Document, ValidationResult } from "../types/claim";

export interface ClaimPackSummary {
  claimId: string;
  patientName: string;
  insurerName: string;
  totalDocuments: number;
  status: "ready_for_review" | "needs_attention";
  missingItems: ValidationResult[];
  inconsistencies: ValidationResult[];
  unverifiedItems: ValidationResult[];
  passedChecks: ValidationResult[];
}

// Group validation results so the UI or export can show missing items,
// mismatches, and unverified items separately without hiding uncertainty
export function buildClaimPackSummary(
  claim: Claim,
  documents: Document[],
  validations: ValidationResult[]
): ClaimPackSummary {
  const claimDocs = documents.filter((doc) => doc.claimId === claim.id);

  const missingItems = validations.filter((v) => v.outcome === "missing");
  const inconsistencies = validations.filter(
    (v) => v.outcome === "inconsistent"
  );
  const unverifiedItems = validations.filter(
    (v) => v.outcome === "unverified"
  );
  const passedChecks = validations.filter((v) => v.outcome === "ok");

  // Any missing doc, inconsistency, or unverified check means human review still needs attention
  const hasBlockersOrWarnings =
    missingItems.length > 0 ||
    inconsistencies.length > 0 ||
    unverifiedItems.length > 0;

  return {
    claimId: claim.id,
    patientName: claim.patientName,
    insurerName: claim.insurerName,
    totalDocuments: claimDocs.length,
    status: hasBlockersOrWarnings ? "needs_attention" : "ready_for_review",
    missingItems,
    inconsistencies,
    unverifiedItems,
    passedChecks,
  };
}