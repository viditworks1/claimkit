import { ExtractedField } from "../types/claim";
import { ExtractionCandidate } from "./extractor";

interface GeminiFieldResult {
  fieldName?: string;
  value?: string | number | null;
  confidence?: number;
}

// Call Gemini structured JSON output only for candidates flagged with needsAiEscalation
async function inferEscalatedBatchWithGemini(params: {
  missingFieldNames: string[];
  rawText: string;
  apiKey: string;
}): Promise<Record<string, GeminiFieldResult>> {
  const { missingFieldNames, rawText, apiKey } = params;
  const resultsByField: Record<string, GeminiFieldResult> = {};

  const prompt = [
    "Extract only the requested fields from the insurance/hospital document text below.",
    `Requested fields: ${missingFieldNames.join(", ")}`,
    "Rules: Return null for any field not clearly present. Never guess or fabricate numbers or names.",
    "Respond strictly as a JSON array of objects with keys: fieldName, value, confidence (0 to 1).",
    "Document text:",
    rawText.slice(0, 4000),
  ].join("\n");

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
    apiKey
  )}`;

  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0,
        responseMimeType: "application/json",
      },
    }),
  });

  if (!res.ok) {
    return resultsByField;
  }

  const data = await res.json();
  const rawJsonText =
    data?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";

  if (!rawJsonText) {
    return resultsByField;
  }

  const parsed = JSON.parse(rawJsonText);
  if (Array.isArray(parsed)) {
    for (const item of parsed) {
      if (item && typeof item.fieldName === "string") {
        resultsByField[item.fieldName] = {
          fieldName: item.fieldName,
          value: item.value ?? null,
          confidence:
            typeof item.confidence === "number" ? item.confidence : 0.55,
        };
      }
    }
  }

  return resultsByField;
}

// Selective AI escalation hook: skips deterministic hits and guards against missing API keys
export async function resolveEscalatedFields(params: {
  candidates: ExtractionCandidate[];
  rawText: string;
}): Promise<ExtractedField[]> {
  const { candidates, rawText } = params;
  const escalatedCandidates = candidates.filter((c) => c.needsAiEscalation);

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  let inferredByField: Record<string, GeminiFieldResult> = {};

  if (escalatedCandidates.length > 0 && rawText.trim() && apiKey) {
    const fieldNameSet: Record<string, boolean> = {};
    for (const c of escalatedCandidates) {
      fieldNameSet[c.field.fieldName] = true;
    }
    const uniqueFieldNames = Object.keys(fieldNameSet);

    try {
      inferredByField = await inferEscalatedBatchWithGemini({
        missingFieldNames: uniqueFieldNames,
        rawText,
        apiKey,
      });
    } catch {
      // Fall back to low-confidence unreviewed fields if network or model call fails
      inferredByField = {};
    }
  }

  return candidates.map((candidate) => {
    if (!candidate.needsAiEscalation) {
      return candidate.field;
    }

    const inferred = inferredByField[candidate.field.fieldName];
    const hasInferredValue =
      inferred &&
      inferred.value !== null &&
      inferred.value !== undefined &&
      String(inferred.value).trim() !== "";

    if (hasInferredValue) {
      const safeConfidence = Math.min(
        Math.max(inferred.confidence ?? 0.55, 0.1),
        0.75
      );
      return {
        ...candidate.field,
        value: inferred.value as string | number,
        confidence: safeConfidence,
        reviewStatus: "unreviewed",
      };
    }

    return {
      ...candidate.field,
      value: candidate.field.value,
      confidence: Math.min(candidate.field.confidence, 0.4),
      reviewStatus: "unreviewed",
    };
  });
}