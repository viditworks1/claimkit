import { NextRequest, NextResponse } from "next/server";
// Use "@/" alias so imports resolve cleanly whether files live under src/ or root
import { evaluateClaimPack, DocumentTextInput } from "@/lib/claimRunner";
import { Claim } from "@/types/claim";

// Default sample claim and documents so GET /api/claims/evaluate works out of the box
const SAMPLE_CLAIM: Claim = {
  id: "claim_001",
  insurerName: "Star Health",
  policyholderName: "Rajesh Verma",
  patientName: "Rajesh Verma",
  admissionDate: "2026-10-12",
  dischargeDate: "2026-10-16",
  claimType: "reimbursement",
};

const SAMPLE_INPUTS: DocumentTextInput[] = [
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

// Supports quick inspection via GET using sample data
export async function GET() {
  const result = await evaluateClaimPack({
    claim: SAMPLE_CLAIM,
    inputs: SAMPLE_INPUTS,
  });

  return NextResponse.json(result);
}

// Supports posting custom claim and document text payloads via POST
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const claim: Claim = body?.claim ?? SAMPLE_CLAIM;
    const inputs: DocumentTextInput[] = Array.isArray(body?.inputs)
      ? body.inputs
      : SAMPLE_INPUTS;

    const result = await evaluateClaimPack({ claim, inputs });
    return NextResponse.json(result);
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body" },
      { status: 400 }
    );
  }
}