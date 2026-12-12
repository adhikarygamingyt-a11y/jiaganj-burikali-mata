import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_DONATION_SETTINGS,
  buildDonationsCsv,
  buildUpiPaymentLinks,
  computeDonationStats,
  isDuplicateActiveUtr,
  normalizeAndValidateUtr,
  sanitizeCsvCell,
  sanitizePublicDonationConfig,
  validateDonationAmount,
  validateUpiId,
  type DonationRecord,
} from './donations';

function makeRecord(overrides: Partial<DonationRecord> = {}): DonationRecord {
  return {
    id: 'don-1',
    referenceCode: 'BKM-20261212-AB12CD',
    donorName: 'Suman Sen',
    donorPhone: '9876543210',
    donorEmail: 'suman@example.com',
    amount: 251,
    utr: '434719283746',
    paymentApp: 'gpay',
    donorNote: 'Pushpanjali',
    status: 'pending',
    adminNote: '',
    rejectionReason: '',
    verifiedBy: null,
    verifiedAt: null,
    createdAt: '2026-12-12T10:00:00.000Z',
    updatedAt: '2026-12-12T10:00:00.000Z',
    ...overrides,
  };
}

test('validateUpiId accepts valid official UPI ID and rejects malformed ones', () => {
  assert.deepEqual(validateUpiId('8170847192@fam'), { ok: true, upiId: '8170847192@fam' });
  assert.equal(validateUpiId('invalid-upi').ok, false);
  assert.equal(validateUpiId('foo..bar@upi').ok, false);
  assert.equal(validateUpiId('').ok, false);
});

test('validateDonationAmount supports voluntary user-defined amounts >= 1 INR', () => {
  assert.deepEqual(validateDonationAmount('251'), { ok: true, amount: 251 });
  assert.deepEqual(validateDonationAmount(51.5), { ok: true, amount: 51.5 });
  assert.equal(validateDonationAmount('0').ok, false);
  assert.equal(validateDonationAmount('-100').ok, false);
  assert.equal(validateDonationAmount('abc').ok, false);
  assert.equal(validateDonationAmount(20000000).ok, false);
});

test('normalizeAndValidateUtr cleans whitespace/hyphens and rejects trivial fake patterns', () => {
  assert.deepEqual(normalizeAndValidateUtr(' 4347-1928 3746 '), {
    ok: true,
    utr: '434719283746',
  });
  assert.equal(normalizeAndValidateUtr('12345').ok, false);
  assert.equal(normalizeAndValidateUtr('000000000000').ok, false);
  assert.equal(normalizeAndValidateUtr('AAAAAAAAAAAA').ok, false);
  assert.equal(normalizeAndValidateUtr('4347$%^&1234').ok, false);
});

test('isDuplicateActiveUtr blocks duplicate pending/verified UTRs while allowing retry after failed rejection', () => {
  const records = [
    makeRecord({ id: '1', utr: '434719283746', status: 'pending' }),
    makeRecord({ id: '2', utr: '998877665544', status: 'failed' }),
  ];
  assert.equal(isDuplicateActiveUtr(records, '434719283746'), true);
  assert.equal(isDuplicateActiveUtr(records, '998877665544'), false);
});

test('buildUpiPaymentLinks pre-fills official UPI ID, amount, and required donation description', () => {
  const links = buildUpiPaymentLinks({
    upiId: '8170847192@fam',
    payeeName: 'Shri Shri Buri Kali Mata',
    amount: 108,
    note: 'Donation for Maa Burikali Mata',
    referenceCode: 'BKM-20261212-XYZ123',
  });
  assert.match(links.upiUri, /^upi:\/\/pay\?/);
  assert.ok(links.upiUri.includes('pa=8170847192%40fam') || links.upiUri.includes('pa=8170847192@fam'));
  assert.ok(links.upiUri.includes('am=108.00'));
  assert.ok(links.upiUri.includes('cu=INR'));
  assert.ok(links.upiUri.includes('tn=Donation%20for%20Maa%20Burikali%20Mata'));
  assert.ok(links.gpayUri.startsWith('tez://upi/pay?'));
  assert.ok(links.phonepeUri.startsWith('phonepe://pay?'));
  assert.ok(links.paytmUri.startsWith('paytmmp://pay?'));
});

test('computeDonationStats counts only verified amounts toward totalVerifiedAmount', () => {
  const stats = computeDonationStats([
    makeRecord({ id: '1', amount: 500, status: 'verified' }),
    makeRecord({ id: '2', amount: 250, status: 'pending', utr: '112233445566' }),
    makeRecord({ id: '3', amount: 1000, status: 'failed', utr: '223344556677' }),
    makeRecord({ id: '4', amount: 101, status: 'verified', utr: '334455667788' }),
  ]);
  assert.equal(stats.totalVerifiedAmount, 601);
  assert.equal(stats.verifiedCount, 2);
  assert.equal(stats.pendingCount, 1);
  assert.equal(stats.pendingAmount, 250);
  assert.equal(stats.failedCount, 1);
  assert.equal(stats.totalCount, 4);
});

test('sanitizePublicDonationConfig omits donor PII and UTR list', () => {
  const pub = sanitizePublicDonationConfig(DEFAULT_DONATION_SETTINGS, [
    makeRecord({ amount: 300, status: 'verified' }),
  ]);
  assert.equal(pub.upiId, '8170847192@fam');
  assert.equal(pub.verifiedTotalAmount, 300);
  assert.equal('donations' in pub, false);
  assert.equal('donorPhone' in pub, false);
});

test('CSV export neutralizes formula injection cells', () => {
  assert.equal(sanitizeCsvCell('=cmd|"/c calc"!A0'), `"'=cmd|""/c calc""!A0"`);
  const csv = buildDonationsCsv([
    makeRecord({ donorName: '=HACK', amount: 501, status: 'verified' }),
  ]);
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes(`"'=HACK"`));
  assert.ok(csv.includes('"501.00"'));
});
