import { ClaimPackSummary, buildClaimPackSummary } from "./packBuilder";
import {
  Claim,
  Document,
  ExtractedField,
  ValidationResult,
} from "../types/claim";

export interface SubmissionPack {
  packId: string;
  generatedAt: string;
  canSubmit: boolean;
  blockingReasons: string[];
  claim: Claim;
  documents: Document[];
  extractedFields: ExtractedField[];
  validations: ValidationResult[];
  summary: ClaimPackSummary;
}

// Assemble a complete submission pack and evaluate hard submission readiness rules
export function buildSubmissionPack(params: {
  claim: Claim;
  documents: Document[];
  extractedFields: ExtractedField[];
  validations: ValidationResult[];
  requireAllFieldsConfirmed?: boolean;
}): SubmissionPack {
  const {
    claim,
    documents,
    extractedFields,
    validations,
    requireAllFieldsConfirmed = false,
  } = params;

  const summary = buildClaimPackSummary(claim, documents, validations);
  const blockingReasons: string[] = [];

  // Block submission if any required document is missing
  for (const v of validations) {
    if (v.outcome === "missing") {
      blockingReasons.push(`${v.ruleId}: ${v.message}`);
    } else if (v.outcome === "inconsistent") {
      blockingReasons.push(`${v.ruleId}: ${v.message}`);
    }
  }

  // Optional strict gate requiring human confirmation on populated extracted fields
  if (requireAllFieldsConfirmed) {
    const unconfirmedPopulated = extractedFields.filter(
      (f) => f.value !== null && f.reviewStatus !== "confirmed"
    );
    if (unconfirmedPopulated.length > 0) {
      blockingReasons.push(
        `UNCONFIRMED_FIELDS: ${unconfirmedPopulated.length} extracted field(s) still require human confirmation.`
      );
    }
  }

  return {
    packId: `pack_${claim.id}`,
    generatedAt: new Date().toISOString(),
    canSubmit: blockingReasons.length === 0,
    blockingReasons,
    claim,
    documents,
    extractedFields,
    validations,
    summary,
  };
}