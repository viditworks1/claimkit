export type DocumentCategory =
  | "final_bill"
  | "payment_receipt"
  | "discharge_summary"
  | "prescription"
  | "investigation_report"
  | "pharmacy_bill"
  | "claim_form"
  | "unknown";

export type ProcessingStatus = "uploaded" | "extracting" | "extracted" | "failed";

export type ReviewStatus = "unreviewed" | "confirmed" | "corrected";

export type ValidationOutcome = "ok" | "missing" | "inconsistent" | "unverified";

export interface Claim {
  id: string;
  insurerName: string;
  policyholderName: string;
  patientName: string;
  admissionDate: string;
  dischargeDate: string;
  claimType: "reimbursement";
}

export interface Document {
  id: string;
  claimId: string;
  fileName: string;
  mimeType: string;
  category: DocumentCategory;
  status: ProcessingStatus;
}

export interface ExtractedField {
  id: string;
  claimId: string;
  documentId: string;
  fieldName: string;
  value: string | number | null;
  pageNumber?: number;
  confidence: number;
  reviewStatus: ReviewStatus;
}

export interface ValidationResult {
  ruleId: string;
  outcome: ValidationOutcome;
  message: string;
  evidenceDocumentIds: string[];
}