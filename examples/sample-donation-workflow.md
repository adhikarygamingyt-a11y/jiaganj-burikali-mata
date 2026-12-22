# Sample Donation Workflow (Fictional Data Only)

> **Reminder:** All names, amounts, UTRs, and reference codes below are completely fictional. Never place real donor records in examples or documentation.

## 1. Public Visitor Opens Donation Section
Frontend calls:
```http
GET /api/donations/config
```
Response includes only UPI settings and aggregate `verifiedTotalAmount` / `verifiedCount` (no donor names, emails, phones, or UTRs).

## 2. Visitor Initiates Voluntary UPI Transfer & Submits UTR
Visitor pays `₹101` externally via a UPI app, then submits the fictional 12-digit UTR `123456789012`:
```http
POST /api/donations/submit-utr
Content-Type: application/json

{
  "donorName": "Aarav Sample",
  "amount": 101,
  "utr": "123456789012",
  "paymentApp": "upi_qr",
  "donorNote": "Sample seva"
}
```
Server stores the record strictly with `status: "pending"` and returns HTTP `201` with reference code `BKM-20261222-DEMO01`.

**Why `pending`?** A valid 12-digit UTR string does **not** prove funds cleared.

## 3. Authorized Admin Reconciles Against Bank/UPI Statement
Admin logs in at `/login` -> opens `/admin` -> Donations tab -> checks the bank/UPI statement for `123456789012` (`₹101.00`):
- **If matched:** Marks `verified` (`POST /api/donations/admin/don_sample00000001/status` with `{ "status": "verified" }`). Now counted in `verifiedTotalAmount`.
- **If missing/mismatched:** Marks `failed` with a `rejectionReason`. The UTR is released so the devotee can resubmit the corrected UTR.

## 4. Safe Export
Admin downloads CSV from `GET /api/donations/admin/export`. All cells pass through `sanitizeCsvCell` so Excel formulas (`=`, `+`, `-`, `@`) are neutralized.
