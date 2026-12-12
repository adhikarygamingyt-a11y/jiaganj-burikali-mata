export type DonationStatus = 'pending' | 'verified' | 'failed';
export type PaymentApp = 'gpay' | 'phonepe' | 'paytm' | 'bhim' | 'upi_qr' | 'other';

export interface DonationSettings {
  id: number;
  enabled: boolean;
  upiId: string;
  payeeName: string;
  description: string;
  customQrDataUrl: string | null;
  updatedAt: string;
}

export interface DonationRecord {
  id: string;
  referenceCode: string;
  donorName: string;
  donorPhone: string;
  donorEmail: string;
  amount: number;
  utr: string;
  paymentApp: PaymentApp;
  donorNote: string;
  status: DonationStatus;
  adminNote: string;
  rejectionReason: string;
  verifiedBy: string | null;
  verifiedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DonationStats {
  totalVerifiedAmount: number;
  verifiedCount: number;
  pendingCount: number;
  pendingAmount: number;
  failedCount: number;
  totalCount: number;
}

export const DEFAULT_DONATION_SETTINGS: DonationSettings = {
  id: 1,
  enabled: true,
  upiId: '8170847192@fam',
  payeeName: 'Shri Shri Buri Kali Mata',
  description: 'Donation for Maa Burikali Mata',
  customQrDataUrl: null,
  updatedAt: new Date(0).toISOString(),
};

export const DEVOTIONAL_DONATION_MESSAGE =
  'মায়ের সেবায় আপনার সাধ্যমতো স্বেচ্ছায় অনুদান প্রদান করুন। আপনার প্রতিটি ছোট-বড় সহযোগিতা মায়ের সেবা ও মন্দিরের উন্নয়নে অমূল্য অবদান রাখবে। জয় মা বুড়িকালী। 🙏';

const UPI_ID_REGEX = /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9.-]{2,32}$/;
const UTR_REGEX = /^[A-Z0-9]{8,35}$/;

export function validateUpiId(raw: unknown): { ok: true; upiId: string } | { ok: false; error: string } {
  const upiId = String(raw ?? '').trim();
  if (!upiId || !UPI_ID_REGEX.test(upiId) || upiId.includes('..')) {
    return {
      ok: false,
      error: 'Enter a valid official UPI ID (for example: 8170847192@fam).',
    };
  }
  return { ok: true, upiId };
}

export function validateDonationAmount(
  raw: unknown
): { ok: true; amount: number } | { ok: false; error: string } {
  const num = typeof raw === 'number' ? raw : Number(String(raw ?? '').trim());
  if (!Number.isFinite(num) || num <= 0) {
    return {
      ok: false,
      error: 'অনুগ্রহ করে ১ টাকা বা তার বেশি একটি সঠিক অনুদানের পরিমাণ লিখুন।',
    };
  }
  if (num < 1) {
    return {
      ok: false,
      error: 'ন্যূনতম অনুদান ১ টাকা (₹1) হতে হবে।',
    };
  }
  if (num > 10_000_000) {
    return {
      ok: false,
      error: 'একবারে সর্বোচ্চ ₹1,00,00,000 পর্যন্ত অনুদান গ্রহণ করা যায়।',
    };
  }
  const rounded = Math.round(num * 100) / 100;
  return { ok: true, amount: rounded };
}

export function normalizeAndValidateUtr(
  raw: unknown
): { ok: true; utr: string } | { ok: false; error: string } {
  const cleaned = String(raw ?? '')
    .trim()
    .replace(/[\s-]+/g, '')
    .toUpperCase();
  if (!cleaned || !UTR_REGEX.test(cleaned)) {
    return {
      ok: false,
      error: 'সঠিক ৮ থেকে ৩৫ অক্ষরের UTR / UPI Transaction ID প্রদান করুন (সাধারণত ১২ সংখ্যার হয়)।',
    };
  }
  if (/^([A-Z0-9])\1+$/.test(cleaned)) {
    return {
      ok: false,
      error: 'অনুগ্রহ করে একটি বৈধ এবং প্রকৃত UTR / Transaction ID প্রদান করুন।',
    };
  }
  return { ok: true, utr: cleaned };
}

export function isDuplicateActiveUtr(records: DonationRecord[], normalizedUtr: string): boolean {
  const target = normalizedUtr.trim().toUpperCase();
  return records.some(
    (r) => r.utr.trim().toUpperCase() === target && (r.status === 'pending' || r.status === 'verified')
  );
}

export function generateDonationReferenceCode(date = new Date(), suffix = ''): string {
  const ymd = date.toISOString().slice(0, 10).replace(/-/g, '');
  const code = (suffix || Math.random().toString(36).slice(2, 8)).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6).padEnd(6, 'X');
  return `BKM-${ymd}-${code}`;
}

export function buildUpiPaymentLinks(params: {
  upiId: string;
  payeeName?: string;
  amount: number;
  note?: string;
  referenceCode?: string;
}): {
  upiUri: string;
  gpayUri: string;
  phonepeUri: string;
  paytmUri: string;
  bhimUri: string;
} {
  const validUpi = validateUpiId(params.upiId);
  const pa = validUpi.ok ? validUpi.upiId : DEFAULT_DONATION_SETTINGS.upiId;
  const pn = (params.payeeName || DEFAULT_DONATION_SETTINGS.payeeName).trim().slice(0, 80) || DEFAULT_DONATION_SETTINGS.payeeName;
  const tn = (params.note || DEFAULT_DONATION_SETTINGS.description).trim().slice(0, 80) || DEFAULT_DONATION_SETTINGS.description;
  const validAmt = validateDonationAmount(params.amount);
  const am = validAmt.ok ? validAmt.amount.toFixed(2) : '1.00';

  const queryParts = [
    `pa=${pa}`,
    `pn=${encodeURIComponent(pn)}`,
    `am=${am}`,
    `cu=INR`,
    `tn=${encodeURIComponent(tn)}`,
  ];
  if (params.referenceCode && /^[A-Za-z0-9_-]{4,40}$/.test(params.referenceCode)) {
    queryParts.push(`tr=${encodeURIComponent(params.referenceCode)}`);
  }
  const query = queryParts.join('&');

  const upiUri = `upi://pay?${query}`;
  return {
    upiUri,
    gpayUri: `tez://upi/pay?${query}`,
    phonepeUri: `phonepe://pay?${query}`,
    paytmUri: `paytmmp://pay?${query}`,
    bhimUri: upiUri,
  };
}

export function computeDonationStats(records: DonationRecord[]): DonationStats {
  let totalVerifiedAmount = 0;
  let verifiedCount = 0;
  let pendingCount = 0;
  let pendingAmount = 0;
  let failedCount = 0;

  for (const rec of records) {
    const amt = Number.isFinite(rec.amount) && rec.amount > 0 ? rec.amount : 0;
    if (rec.status === 'verified') {
      verifiedCount += 1;
      totalVerifiedAmount += amt;
    } else if (rec.status === 'pending') {
      pendingCount += 1;
      pendingAmount += amt;
    } else if (rec.status === 'failed') {
      failedCount += 1;
    }
  }

  return {
    totalVerifiedAmount: Math.round(totalVerifiedAmount * 100) / 100,
    verifiedCount,
    pendingCount,
    pendingAmount: Math.round(pendingAmount * 100) / 100,
    failedCount,
    totalCount: records.length,
  };
}

export function sanitizePublicDonationConfig(
  settings: DonationSettings,
  records: DonationRecord[]
) {
  const stats = computeDonationStats(records);
  return {
    enabled: settings.enabled !== false,
    upiId: settings.upiId || DEFAULT_DONATION_SETTINGS.upiId,
    payeeName: settings.payeeName || DEFAULT_DONATION_SETTINGS.payeeName,
    description: settings.description || DEFAULT_DONATION_SETTINGS.description,
    customQrDataUrl: settings.customQrDataUrl || null,
    updatedAt: settings.updatedAt,
    verifiedTotalAmount: stats.totalVerifiedAmount,
    verifiedCount: stats.verifiedCount,
  };
}

export function sanitizeCsvCell(value: unknown): string {
  const raw = String(value ?? '').replace(/\r?\n/g, ' ');
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function buildDonationsCsv(records: DonationRecord[]): string {
  const header = [
    'Reference Code',
    'Donor Name',
    'Amount (INR)',
    'UTR / Transaction ID',
    'Payment App',
    'Status',
    'Phone',
    'Email',
    'Donor Note',
    'Verified By',
    'Verified At',
    'Rejection Reason',
    'Admin Note',
    'Submitted At',
  ];
  const lines = [header.map(sanitizeCsvCell).join(',')];
  for (const r of records) {
    lines.push(
      [
        r.referenceCode,
        r.donorName,
        r.amount.toFixed(2),
        r.utr,
        r.paymentApp,
        r.status,
        r.donorPhone,
        r.donorEmail,
        r.donorNote,
        r.verifiedBy || '',
        r.verifiedAt || '',
        r.rejectionReason || '',
        r.adminNote || '',
        r.createdAt,
      ]
        .map(sanitizeCsvCell)
        .join(',')
    );
  }
  return `\uFEFF${lines.join('\r\n')}`;
}
