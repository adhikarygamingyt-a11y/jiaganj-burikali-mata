# Donation System Workflow

Implemented in `server/donations.ts`, `server.ts` (`/api/donations/*`), `src/components/DonationSection.tsx`, and `src/components/DonationAdminPanel.tsx`.

> **Critical Payment Verification Rule:**  
> A valid UTR / Transaction ID format does **not** prove that money was received. Do **not** auto-verify donations solely from user input or UTR regex matching. All submissions remain in `pending` status until an authorized administrator reconciles the transfer against the temple's bank/UPI statement (or a future trusted payment gateway integration).

## Supported States (`DonationStatus`)

| Status | Meaning | Counted in Public Total? | Blocks Duplicate UTR? |
| :--- | :--- | :--- | :--- |
| `pending` | Submitted by devotee, awaiting admin reconciliation | No | Yes |
| `verified` | Confirmed by authorized admin | Yes (`totalVerifiedAmount`) | Yes |
| `failed` | Rejected / invalid / not received | No | No (allows retry) |

## End-to-End Flow

1. **Public Config Fetch (`GET /api/donations/config`)**  
   Returns enabled flag, UPI ID, payee name, description, optional custom QR image, and aggregate `verifiedTotalAmount` / `verifiedCount`. **Omits all donor PII and UTR strings.**
2. **UPI Intent / QR Generation (`buildUpiPaymentLinks`)**  
   Generates deep links for standard UPI (`upi://pay`), Google Pay (`tez://upi/pay`), PhonePe (`phonepe://pay`), Paytm (`paytmmp://pay`), and BHIM.
3. **UTR Submission (`POST /api/donations/submit-utr`)**  
   - Checks donations are enabled (`503` if disabled).
   - Validates voluntary amount (`₹1` to `₹1,00,00,000`, rounded to 2 decimal places).
   - Normalizes UTR (strips spaces/hyphens, uppercases), checks regex `^[A-Z0-9]{8,35}$`, and rejects trivial repeated characters (e.g. `111111111111`).
   - Rejects duplicate active UTRs (`pending` or `verified`) with HTTP `409`.
   - Generates reference code (`BKM-YYYYMMDD-XXXXXX`) if caller does not pass a valid one.
   - Saves record strictly with `status: "pending"`.
   - Appends an admin notification entry and broadcasts SSE updates without exposing PII publicly.
4. **Status Lookup (`POST /api/donations/check-status`)**  
   Allows devotees to check the status of their submitted donation.
5. **Admin Review & Action (`GET /api/donations/admin`, `POST /api/donations/admin/:id/status`)**  
   Authorized admins review pending records against bank/UPI receipts and update status to `verified` or `failed` (with optional `adminNote` / `rejectionReason`).
6. **Formula-Safe CSV Export (`GET /api/donations/admin/export`)**  
   Outputs UTF-8 CSV with `\uFEFF` BOM for Excel compatibility. Every cell passes through `sanitizeCsvCell`, prefixing values starting with `=`, `+`, `-`, `@`, `\t`, or `\r` with a single quote (`'`) to prevent spreadsheet formula injection.

## Automated Unit Coverage (`server/donations.test.ts`)

Covers UPI ID validation, amount bounds, UTR normalization & fake-pattern rejection, duplicate active-UTR blocking (including retry after `failed`), UPI deep-link construction, verified-only totals, PII omission from public config, and CSV formula sanitization.

See fictional example walkthrough: [`examples/sample-donation-workflow.md`](../examples/sample-donation-workflow.md).
