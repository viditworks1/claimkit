import { ExtractedField } from "../types/claim";

export interface ExtractionCandidate {
  field: ExtractedField;
  needsAiEscalation: boolean;
}

// Deterministic rule-based extractor for common hospital bill, receipt, and discharge fields
export function extractFieldsFromText(params: {
  claimId: string;
  documentId: string;
  text: string;
  pageNumber?: number;
}): ExtractionCandidate[] {
  const { claimId, documentId, text, pageNumber = 1 } = params;
  const candidates: ExtractionCandidate[] = [];

  // 1. Match Indian rupee bill amounts (e.g., "Total: Rs. 85,400" or "Net Payable: Rs. 64,500")
  const amountMatch = text.match(
    /(?:total|net\s*payable|grand\s*total|bill\s*amount)\s*[:\-]?\s*(?:rs\.?|₹|inr)?\s*([\d,]+(?:\.\d{1,2})?)/i
  );

  if (amountMatch && amountMatch[1]) {
    const numericValue = Number(amountMatch[1].replace(/,/g, ""));
    if (Number.isFinite(numericValue) && numericValue > 0) {
      candidates.push({
        field: {
          id: `${documentId}_${pageNumber}_bill_amount`,
          claimId,
          documentId,
          fieldName: "bill_amount",
          value: numericValue,
          pageNumber,
          confidence: 0.9,
          reviewStatus: "unreviewed",
        },
        needsAiEscalation: false,
      });
    }
  } else {
    candidates.push({
      field: {
        id: `${documentId}_${pageNumber}_bill_amount`,
        claimId,
        documentId,
        fieldName: "bill_amount",
        value: null,
        pageNumber,
        confidence: 0.2,
        reviewStatus: "unreviewed",
      },
      needsAiEscalation: true,
    });
  }

  // 2. Match explicit payment receipt amounts (e.g., "Receipt Amount: Rs. 64,500" or "Amount Paid: Rs. 64,500")
  const paymentMatch = text.match(
    /(?:receipt\s*amount|amount\s*paid|paid\s*(?:amount|via\s*[a-z]+)?)\s*[:\-]?\s*(?:rs\.?|₹|inr)?\s*([\d,]+(?:\.\d{1,2})?)/i
  );

  if (paymentMatch && paymentMatch[1]) {
    const paymentValue = Number(paymentMatch[1].replace(/,/g, ""));
    if (Number.isFinite(paymentValue) && paymentValue > 0) {
      candidates.push({
        field: {
          id: `${documentId}_${pageNumber}_payment_amount`,
          claimId,
          documentId,
          fieldName: "payment_amount",
          value: paymentValue,
          pageNumber,
          confidence: 0.9,
          reviewStatus: "unreviewed",
        },
        needsAiEscalation: false,
      });
    }
  }

  // 3. Match invoice / receipt numbers (require explicit delimiter/label and at least one digit)
  const invoiceMatch = text.match(
    /(?:invoice|receipt|bill)\s*(?:no\.?|number|#)?\s*[:\-]\s*([A-Z0-9][A-Z0-9\-\/]{2,24})/i
  );
  const rawInvoice = invoiceMatch?.[1]?.trim() ?? null;
  const hasDigit = rawInvoice ? /\d/.test(rawInvoice) : false;

  if (rawInvoice && hasDigit) {
    candidates.push({
      field: {
        id: `${documentId}_${pageNumber}_invoice_number`,
        claimId,
        documentId,
        fieldName: "invoice_number",
        value: rawInvoice,
        pageNumber,
        confidence: 0.85,
        reviewStatus: "unreviewed",
      },
      needsAiEscalation: false,
    });
  } else {
    candidates.push({
      field: {
        id: `${documentId}_${pageNumber}_invoice_number`,
        claimId,
        documentId,
        fieldName: "invoice_number",
        value: null,
        pageNumber,
        confidence: 0.25,
        reviewStatus: "unreviewed",
      },
      needsAiEscalation: true,
    });
  }

  // 4. Match patient name deterministically across bill, discharge, and receipt lines
  const patientMatch = text.match(
    /patient\s*(?:name)?\s*[:\-]\s*([A-Za-z][A-Za-z .'-]{1,60}?)(?=\s+(?:admitted|discharged|invoice|receipt|bill|net\s*payable|total|amount\s*paid|paid|age|sex|gender)\b|$)/i
  );

  if (patientMatch && patientMatch[1]) {
    candidates.push({
      field: {
        id: `${documentId}_${pageNumber}_patient_name`,
        claimId,
        documentId,
        fieldName: "patient_name",
        value: patientMatch[1].trim(),
        pageNumber,
        confidence: 0.85,
        reviewStatus: "unreviewed",
      },
      needsAiEscalation: false,
    });
  } else {
    candidates.push({
      field: {
        id: `${documentId}_${pageNumber}_patient_name`,
        claimId,
        documentId,
        fieldName: "patient_name",
        value: null,
        pageNumber,
        confidence: 0.25,
        reviewStatus: "unreviewed",
      },
      needsAiEscalation: true,
    });
  }

  return candidates;
}