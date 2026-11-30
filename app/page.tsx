export default function HomePage() {
  const requiredDocuments = [
    "Hospital final bill",
    "Payment receipts",
    "Discharge summary",
    "Prescriptions & investigation reports",
    "Pharmacy bills",
    "Insurer reimbursement claim form",
  ];

  return (
    <main className="min-h-screen p-8 max-w-2xl mx-auto">
      <h1 className="text-3xl font-bold">ClaimKit</h1>
      <p className="mt-2 text-gray-600">
        Turn scattered hospital and insurance documents into an organised,
        human-reviewed reimbursement submission pack.
      </p>

      <section className="mt-6">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">
          Typical documents needed
        </h2>
        <ul className="mt-2 list-disc list-inside space-y-1 text-gray-800">
          {requiredDocuments.map((doc) => (
            <li key={doc}>{doc}</li>
          ))}
        </ul>
      </section>

      <div className="mt-8">
        <button
          type="button"
          className="px-4 py-2 bg-black text-white rounded"
        >
          Start a New Claim
        </button>
      </div>
    </main>
  );
}