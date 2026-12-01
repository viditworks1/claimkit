import { resolveEscalatedFields } from "./aiEscalator";
import { extractFieldsFromText, ExtractionCandidate } from "./extractor";
import { buildClaimPackSummary, ClaimPackSummary } from "./packBuilder";
import { checkClaimConsistency, checkRequiredDocuments } from "./validators";
import {
  Claim,
  Document,
  ExtractedField,
  ValidationResult,
} from "../types/claim";

export interface DocumentTextInput {
  document: Document;
  text: string;
  pageNumber?: number;
}

export interface ClaimEvaluationOutput {
  summary: ClaimPackSummary;
  extractedFields: ExtractedField[];
  validations: ValidationResult[];
  escalatedCount: number;
}

// Run the full deterministic-first pipeline for a claim's uploaded documents
export async function evaluateClaimPack(params: {
  claim: Claim;
  inputs: DocumentTextInput[];
}): Promise<ClaimEvaluationOutput> {
  const { claim, inputs } = params;

  const documents = inputs.map((item) => item.document);
  const allCandidates: ExtractionCandidate[] = [];
  const combinedText: string[] = [];

  // Step 1 & 2: Extract deterministically first, collecting only ambiguous candidates
  for (const item of inputs) {
    if (item.text.trim()) {
      combinedText.push(item.text);
    }
    const candidates = extractFieldsFromText({
      claimId: claim.id,
      documentId: item.document.id,
      text: item.text,
      pageNumber: item.pageNumber ?? 1,
    });
    allCandidates.push(...candidates);
  }

  // Step 3: Resolve only fields flagged for AI escalation
  const escalatedCount = allCandidates.filter((c) => c.needsAiEscalation).length;
  const extractedFields = await resolveEscalatedFields({
    candidates: allCandidates,
    rawText: combinedText.join("\n\n"),
  });

  // Step 4: Run deterministic required-document and cross-document consistency checks
  const validations: ValidationResult[] = [
    ...checkRequiredDocuments(claim.id, documents),
    ...checkClaimConsistency(claim, documents, extractedFields),
  ];

  // Step 5: Build the human-review summary
  const summary = buildClaimPackSummary(claim, documents, validations);

  return {
    summary,
    extractedFields,
    validations,
    escalatedCount,
  };
}