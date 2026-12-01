import { NextRequest, NextResponse } from "next/server";
import { evaluateClaimPack, DocumentTextInput } from "@/lib/claimRunner";
import { buildSubmissionPack } from "@/lib/submissionPack";
import { Claim, ExtractedField } from "@/types/claim";

// Assemble a full submission pack from claim + document inputs (with optional reviewed fields)
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const claim: Claim | undefined = body?.claim;
    const inputs: DocumentTextInput[] | undefined = body?.inputs;
    const requireAllFieldsConfirmed = Boolean(body?.requireAllFieldsConfirmed);

    if (!claim || !Array.isArray(inputs)) {
      return NextResponse.json(
        { error: "Expected 'claim' object and 'inputs' array in request body" },
        { status: 400 }
      );
    }

    const evaluated = await evaluateClaimPack({ claim, inputs });

    // Apply client-confirmed review statuses if supplied
    const reviewOverrides = new Map<string, ExtractedField["reviewStatus"]>();
    if (Array.isArray(body?.reviewedFields)) {
      for (const item of body.reviewedFields) {
        if (item?.id && item?.reviewStatus) {
          reviewOverrides.set(item.id, item.reviewStatus);
        }
      }
    }

    const mergedFields: ExtractedField[] = evaluated.extractedFields.map((f) => ({
      ...f,
      reviewStatus: reviewOverrides.get(f.id) ?? f.reviewStatus,
    }));

    const pack = buildSubmissionPack({
      claim,
      documents: inputs.map((i) => i.document),
      extractedFields: mergedFields,
      validations: evaluated.validations,
      requireAllFieldsConfirmed,
    });

    return NextResponse.json(pack);
  } catch {
    return NextResponse.json(
      { error: "Failed to build submission pack" },
      { status: 400 }
    );
  }
}