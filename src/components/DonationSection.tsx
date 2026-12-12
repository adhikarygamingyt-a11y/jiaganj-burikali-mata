import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  HeartHandshake,
  QrCode,
  Search,
  ShieldCheck,
  Smartphone,
  XCircle,
} from 'lucide-react';
import { apiBaseUrl } from '@/lib/supabase';

type PaymentApp = 'gpay' | 'phonepe' | 'paytm' | 'bhim' | 'upi_qr' | 'other';
type DonationStatus = 'pending' | 'verified' | 'failed';

interface PublicDonationConfig {
  enabled: boolean;
  upiId: string;
  payeeName: string;
  description: string;
  customQrDataUrl: string | null;
  updatedAt: string;
  verifiedTotalAmount: number;
  verifiedCount: number;
}

interface SubmittedReceipt {
  id: string;
  referenceCode: string;
  amount: number;
  utr: string;
  paymentApp: PaymentApp;
  status: DonationStatus;
  createdAt: string;
}

interface LookupResult {
  referenceCode: string;
  amount: number;
  status: DonationStatus;
  paymentApp: PaymentApp;
  verifiedAt: string | null;
  rejectionReason: string;
  createdAt: string;
  updatedAt: string;
}

const DEFAULT_PUBLIC_CONFIG: PublicDonationConfig = {
  enabled: true,
  upiId: '8170847192@fam',
  payeeName: 'Shri Shri Buri Kali Mata',
  description: 'Donation for Maa Burikali Mata',
  customQrDataUrl: null,
  updatedAt: '',
  verifiedTotalAmount: 0,
  verifiedCount: 0,
};

function makeClientRefCode() {
  const ymd = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase().replace(/[^A-Z0-9]/g, '').padEnd(6, 'K');
  return `BKM-${ymd}-${rand}`;
}

function buildClientUpiLinks(params: {
  upiId: string;
  payeeName: string;
  amount: number;
  note: string;
  referenceCode: string;
}) {
  const am = params.amount.toFixed(2);
  const query = [
    `pa=${params.upiId}`,
    `pn=${encodeURIComponent(params.payeeName)}`,
    `am=${am}`,
    `cu=INR`,
    `tn=${encodeURIComponent(params.note)}`,
    `tr=${encodeURIComponent(params.referenceCode)}`,
  ].join('&');
  const upiUri = `upi://pay?${query}`;
  return {
    upiUri,
    gpayUri: `tez://upi/pay?${query}`,
    phonepeUri: `phonepe://pay?${query}`,
    paytmUri: `paytmmp://pay?${query}`,
    bhimUri: upiUri,
  };
}

function formatIstTime(iso: string) {
  try {
    return new Date(iso).toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function DonationSection({
  idolFallbackSrc,
  onToast,
}: {
  idolFallbackSrc?: string | null;
  onToast?: (msg: string) => void;
}) {
  const [config, setConfig] = useState<PublicDonationConfig>(DEFAULT_PUBLIC_CONFIG);
  const [configLoaded, setConfigLoaded] = useState(false);

  const [amountInput, setAmountInput] = useState('');
  const [donorName, setDonorName] = useState('');
  const [donorPhone, setDonorPhone] = useState('');
  const [donorEmail, setDonorEmail] = useState('');
  const [donorNote, setDonorNote] = useState('');

  const [referenceCode, setReferenceCode] = useState(() => makeClientRefCode());
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [qrMode, setQrMode] = useState<'dynamic' | 'custom'>('dynamic');
  const [copiedUpi, setCopiedUpi] = useState(false);

  const [paymentApp, setPaymentApp] = useState<PaymentApp>('upi_qr');
  const [utrInput, setUtrInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [receipt, setReceipt] = useState<SubmittedReceipt | null>(null);

  const [lookupOpen, setLookupOpen] = useState(false);
  const [lookupRef, setLookupRef] = useState('');
  const [lookupUtr, setLookupUtr] = useState('');
  const [lookupBusy, setLookupBusy] = useState(false);
  const [lookupError, setLookupError] = useState('');
  const [lookupResult, setLookupResult] = useState<LookupResult | null>(null);

  const [imgSrc, setImgSrc] = useState('/maa-kali-idol.jpg');

  const fetchConfig = useCallback(async () => {
    try {
      const resp = await fetch(`${apiBaseUrl}/api/donations/config`);
      if (!resp.ok) return;
      const json = (await resp.json()) as { config?: PublicDonationConfig };
      if (json.config) {
        setConfig(json.config);
      }
    } catch {
      // Keep default fallback
    } finally {
      setConfigLoaded(true);
    }
  }, []);

  useEffect(() => {
    void fetchConfig();
  }, [fetchConfig]);

  useEffect(() => {
    const es = new EventSource(`${apiBaseUrl}/api/realtime`);
    es.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data) as {
          table?: string;
          new?: PublicDonationConfig;
        };
        if (msg.table === 'donation_settings' && msg.new && typeof msg.new.upiId === 'string') {
          setConfig(msg.new);
        }
      } catch {
        // Ignore malformed SSE payload
      }
    };
    return () => {
      es.close();
    };
  }, []);

  const parsedAmount = useMemo(() => {
    const n = Number(amountInput.trim());
    if (!Number.isFinite(n) || n < 1 || n > 10_000_000) return null;
    return Math.round(n * 100) / 100;
  }, [amountInput]);

  const upiLinks = useMemo(() => {
    if (!parsedAmount) return null;
    return buildClientUpiLinks({
      upiId: config.upiId,
      payeeName: config.payeeName,
      amount: parsedAmount,
      note: config.description || 'Donation for Maa Burikali Mata',
      referenceCode,
    });
  }, [config.description, config.payeeName, config.upiId, parsedAmount, referenceCode]);

  useEffect(() => {
    let cancelled = false;
    if (!upiLinks) {
      setQrDataUrl('');
      return;
    }
    void QRCode.toDataURL(upiLinks.upiUri, {
      width: 260,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#150b0f',
        light: '#fff9f0',
      },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [upiLinks]);

  if (configLoaded && !config.enabled) {
    return null;
  }

  const copyUpiId = () => {
    navigator.clipboard
      .writeText(config.upiId)
      .then(() => {
        setCopiedUpi(true);
        onToast?.('Official UPI ID copied');
        window.setTimeout(() => setCopiedUpi(false), 2200);
      })
      .catch(() => {});
  };

  const handleUpiAppClick = (app: PaymentApp) => {
    setPaymentApp(app);
  };

  const handleSubmitUtr = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError('');

    if (!parsedAmount) {
      setSubmitError('অনুগ্রহ করে ১ টাকা বা তার বেশি আপনার ইচ্ছামতো অনুদানের পরিমাণ লিখুন।');
      return;
    }
    if (!utrInput.trim()) {
      setSubmitError('পেমেন্ট করার পর আপনার ১২ সংখ্যার UTR / Transaction ID লিখুন।');
      return;
    }

    setSubmitting(true);
    try {
      const resp = await fetch(`${apiBaseUrl}/api/donations/submit-utr`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: parsedAmount,
          utr: utrInput.trim(),
          paymentApp,
          donorName: donorName.trim(),
          donorPhone: donorPhone.trim(),
          donorEmail: donorEmail.trim(),
          donorNote: donorNote.trim(),
          referenceCode,
        }),
      });
      const json = (await resp.json().catch(() => ({}))) as {
        error?: string;
        donation?: SubmittedReceipt;
        message?: string;
      };
      if (!resp.ok || !json.donation) {
        setSubmitError(json.error || 'UTR জমা দেওয়া যায়নি। অনুগ্রহ করে তথ্য যাচাই করে আবার চেষ্টা করুন।');
      } else {
        setReceipt(json.donation);
        setLookupRef(json.donation.referenceCode);
        setLookupUtr(json.donation.utr);
        setUtrInput('');
        setReferenceCode(makeClientRefCode());
        onToast?.('UTR জমা হয়েছে · যাচাই অপেক্ষমাণ');
      }
    } catch {
      setSubmitError('নেটওয়ার্ক ত্রুটি হয়েছে। অনুগ্রহ করে পুনরায় চেষ্টা করুন।');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLookup = async (e: FormEvent) => {
    e.preventDefault();
    setLookupError('');
    setLookupResult(null);
    if (!lookupRef.trim() || !lookupUtr.trim()) {
      setLookupError('অনুগ্রহ করে Reference ID এবং UTR নম্বর উভয়ই লিখুন।');
      return;
    }
    setLookupBusy(true);
    try {
      const resp = await fetch(`${apiBaseUrl}/api/donations/check-status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          referenceCode: lookupRef.trim(),
          utr: lookupUtr.trim(),
        }),
      });
      const json = (await resp.json().catch(() => ({}))) as {
        error?: string;
        donation?: LookupResult;
      };
      if (!resp.ok || !json.donation) {
        setLookupError(json.error || 'তথ্য খুঁজে পাওয়া যায়নি।');
      } else {
        setLookupResult(json.donation);
      }
    } catch {
      setLookupError('স্টেটাস যাচাই করতে সমস্যা হয়েছে।');
    } finally {
      setLookupBusy(false);
    }
  };

  const renderStatusBadge = (status: DonationStatus) => {
    if (status === 'verified') {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-300">
          <CheckCircle2 className="h-3.5 w-3.5" /> Verified Donation · নিশ্চিত অনুদান
        </span>
      );
    }
    if (status === 'failed') {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-400/40 bg-rose-500/15 px-3 py-1 text-xs font-bold text-rose-300">
          <XCircle className="h-3.5 w-3.5" /> Failed / Unmatched · অমিল বা বাতিল
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-500/15 px-3 py-1 text-xs font-bold text-amber-300">
        <Clock className="h-3.5 w-3.5" /> Pending Verification · যাচাই অপেক্ষমাণ
      </span>
    );
  };

  return (
    <section id="donate" data-testid="donate-section">
      <div className="head scroll-in">
        <span className="eyebrow">Temple Seva · অনলাইন অনুদান</span>
        <h2>Donate for Maa Burikali · মায়ের সেবায় অনুদান</h2>
        <p>Official UPI payment gateway for Shri Shri Buri Kali Mata Mandir, Jiaganj.</p>
      </div>

      <div className="scroll-in grid gap-6 lg:grid-cols-12">
        {/* Left column: Maa Burikali Idol + Bengali Devotional Message + Official UPI Info */}
        <div className="card flex flex-col justify-between gap-5 lg:col-span-5">
          <div className="space-y-4">
            <div className="relative overflow-hidden rounded-2xl border border-[#e6b250]/35 bg-[#0b0608]">
              <img
                src={imgSrc}
                onError={() => {
                  const next = idolFallbackSrc || '/1791452453929.png';
                  if (imgSrc !== next) setImgSrc(next);
                }}
                alt="Maa Burikali Mata of Jiaganj"
                className="aspect-[4/3] w-full object-cover object-top"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0b0608] via-[#0b0608]/75 to-transparent px-4 py-3">
                <p className="text-xs font-semibold tracking-wider text-[#e6b250] uppercase">
                  জিয়াগঞ্জ শ্রীশ্রী বুড়ি কালী মাতা
                </p>
              </div>
            </div>

            <blockquote
              data-testid="donation-devotional-message"
              className="rounded-2xl border border-[#d6212d]/40 bg-gradient-to-br from-[#240b12] to-[#14090c] p-4 text-base leading-relaxed text-[#f4e8d6]"
            >
              মায়ের সেবায় আপনার সাধ্যমতো স্বেচ্ছায় অনুদান প্রদান করুন। আপনার প্রতিটি ছোট-বড় সহযোগিতা মায়ের সেবা ও মন্দিরের উন্নয়নে অমূল্য অবদান রাখবে। জয় মা বুড়িকালী। 🙏
            </blockquote>
          </div>

          <div className="space-y-3 rounded-2xl border border-[#3a2029] bg-[#0b0608]/80 p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold tracking-wider text-[#e6b250] uppercase">
                Official Temple UPI ID
              </span>
              <span className="inline-flex items-center gap-1 text-xs text-emerald-300">
                <ShieldCheck className="h-3.5 w-3.5" /> Direct Temple Account
              </span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#3a2029] bg-[#150b0f] px-3 py-2.5">
              <code
                data-testid="official-upi-id"
                className="font-mono text-sm font-semibold text-[#f4e8d6] sm:text-base"
              >
                {config.upiId}
              </code>
              <button
                type="button"
                onClick={copyUpiId}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#e6b250]/50 px-3 py-1.5 text-xs font-semibold text-[#e6b250] transition hover:bg-[#e6b250] hover:text-[#0b0608]"
              >
                {copiedUpi ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedUpi ? 'Copied' : 'Copy UPI'}
              </button>
            </div>
            <p className="text-xs text-[#b9a495]">
              Payment note: <span className="text-[#f4e8d6]">{config.description}</span>
            </p>
            {config.verifiedCount > 0 && (
              <div className="flex items-center justify-between border-t border-[#3a2029] pt-2.5 text-xs text-[#b9a495]">
                <span>Verified Temple Seva Contributions</span>
                <strong className="text-[#e6b250]">
                  ₹{config.verifiedTotalAmount.toLocaleString('en-IN')} ({config.verifiedCount})
                </strong>
              </div>
            )}
          </div>
        </div>

        {/* Right column: Voluntary Amount + Dynamic UPI QR / App Links + UTR Verification */}
        <div className="card space-y-6 lg:col-span-7">
          <div className="grid gap-5 md:grid-cols-2">
            {/* Step 1: Voluntary amount & donor details */}
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#d6212d] text-xs font-bold text-white">
                  1
                </span>
                <h3 className="text-lg text-[#f4e8d6]">Enter Voluntary Amount · স্বেচ্ছায় অনুদান</h3>
              </div>

              <label>
                অনুদানের পরিমাণ (₹ INR) *
                <input
                  type="number"
                  min={1}
                  max={10000000}
                  step="any"
                  inputMode="decimal"
                  data-testid="donation-amount-input"
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  placeholder="আপনার সাধ্যমতো যেকোনো পরিমাণ লিখুন..."
                />
              </label>

              <label>
                দাতার নাম / Donor Name (ঐচ্ছিক)
                <input
                  type="text"
                  maxLength={80}
                  data-testid="donation-name-input"
                  value={donorName}
                  onChange={(e) => setDonorName(e.target.value)}
                  placeholder="আপনার নাম লিখুন (যেমন: রাহুল সেন)"
                />
              </label>

              <div className="row2">
                <label>
                  মোবাইল নম্বর (ঐচ্ছিক)
                  <input
                    type="tel"
                    maxLength={24}
                    value={donorPhone}
                    onChange={(e) => setDonorPhone(e.target.value)}
                    placeholder="Phone / WhatsApp"
                  />
                </label>
                <label>
                  ইমেল (ঐচ্ছিক)
                  <input
                    type="email"
                    maxLength={120}
                    value={donorEmail}
                    onChange={(e) => setDonorEmail(e.target.value)}
                    placeholder="you@example.com"
                  />
                </label>
              </div>

              <label>
                সংকল্প বা মন্তব্য (ঐচ্ছিক)
                <input
                  type="text"
                  maxLength={240}
                  value={donorNote}
                  onChange={(e) => setDonorNote(e.target.value)}
                  placeholder="যেমন: মায়ের ভোগ / মন্দির উন্নয়ন"
                />
              </label>
            </div>

            {/* Step 2: Dynamic Scannable QR & UPI App Buttons */}
            <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#3a2029] bg-[#0b0608]/85 p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#d6212d] text-xs font-bold text-white">
                    2
                  </span>
                  <h3 className="text-lg text-[#f4e8d6]">Scan & Pay via UPI</h3>
                </div>
                {config.customQrDataUrl && (
                  <div className="flex overflow-hidden rounded-lg border border-[#3a2029] text-xs">
                    <button
                      type="button"
                      onClick={() => setQrMode('dynamic')}
                      className={`px-2.5 py-1 font-semibold ${
                        qrMode === 'dynamic' ? 'bg-[#d6212d] text-white' : 'text-[#b9a495]'
                      }`}
                    >
                      Amount QR
                    </button>
                    <button
                      type="button"
                      onClick={() => setQrMode('custom')}
                      className={`px-2.5 py-1 font-semibold ${
                        qrMode === 'custom' ? 'bg-[#d6212d] text-white' : 'text-[#b9a495]'
                      }`}
                    >
                      Temple QR
                    </button>
                  </div>
                )}
              </div>

              <div className="flex flex-col items-center justify-center gap-2 py-2 text-center">
                {qrMode === 'custom' && config.customQrDataUrl ? (
                  <div className="rounded-2xl border-2 border-[#e6b250]/60 bg-white p-2.5 shadow-lg">
                    <img
                      src={config.customQrDataUrl}
                      alt="Official Maa Burikali Temple UPI QR"
                      className="h-44 w-44 object-contain"
                    />
                  </div>
                ) : parsedAmount && qrDataUrl ? (
                  <div className="rounded-2xl border-2 border-[#e6b250]/60 bg-[#fff9f0] p-2.5 shadow-lg">
                    <img
                      src={qrDataUrl}
                      data-testid="donation-qr-image"
                      alt={`UPI QR Code for ₹${parsedAmount}`}
                      className="h-44 w-44 object-contain"
                    />
                  </div>
                ) : (
                  <div className="flex h-48 w-48 flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-[#3a2029] bg-[#150b0f] px-4 text-center text-xs text-[#b9a495]">
                    <QrCode className="h-10 w-10 text-[#e6b250]/70" />
                    <span>বাঁদিকে অনুদানের পরিমাণ লিখলে এখানে ডাইনামিক UPI QR কোড তৈরি হবে</span>
                  </div>
                )}

                <p className="text-xs text-[#b9a495]">
                  {parsedAmount ? (
                    <>
                      Amount: <strong className="text-[#e6b250]">₹{parsedAmount.toLocaleString('en-IN')}</strong> · Ref:{' '}
                      <span className="font-mono text-[#f4e8d6]">{referenceCode}</span>
                    </>
                  ) : (
                    <span>Supported: Google Pay, PhonePe, Paytm, BHIM</span>
                  )}
                </p>
              </div>

              {upiLinks ? (
                <div className="space-y-2" data-testid="upi-app-links">
                  <div className="grid grid-cols-2 gap-2">
                    <a
                      href={upiLinks.gpayUri}
                      onClick={() => handleUpiAppClick('gpay')}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#3a2029] bg-[#150b0f] px-3 py-2 text-xs font-semibold text-[#f4e8d6] transition hover:border-[#e6b250]"
                    >
                      <Smartphone className="h-3.5 w-3.5 text-[#e6b250]" /> Google Pay
                    </a>
                    <a
                      href={upiLinks.phonepeUri}
                      onClick={() => handleUpiAppClick('phonepe')}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#3a2029] bg-[#150b0f] px-3 py-2 text-xs font-semibold text-[#f4e8d6] transition hover:border-[#e6b250]"
                    >
                      <Smartphone className="h-3.5 w-3.5 text-[#e6b250]" /> PhonePe
                    </a>
                    <a
                      href={upiLinks.paytmUri}
                      onClick={() => handleUpiAppClick('paytm')}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#3a2029] bg-[#150b0f] px-3 py-2 text-xs font-semibold text-[#f4e8d6] transition hover:border-[#e6b250]"
                    >
                      <Smartphone className="h-3.5 w-3.5 text-[#e6b250]" /> Paytm
                    </a>
                    <a
                      href={upiLinks.bhimUri}
                      onClick={() => handleUpiAppClick('bhim')}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#3a2029] bg-[#150b0f] px-3 py-2 text-xs font-semibold text-[#f4e8d6] transition hover:border-[#e6b250]"
                    >
                      <ExternalLink className="h-3.5 w-3.5 text-[#e6b250]" /> BHIM / UPI
                    </a>
                  </div>
                  <p className="text-[11px] text-[#b9a495]">
                    ডাইরেক্ট লিংকে সমস্যা হলে QR স্ক্যান করে বা UPI ID ({config.upiId}) দিয়ে পেমেন্ট করুন।
                  </p>
                </div>
              ) : (
                <div className="rounded-xl border border-[#3a2029] bg-[#150b0f] px-3 py-2 text-center text-xs text-[#b9a495]">
                  UPI অ্যাপ বাটন সক্রিয় করতে প্রথমে অনুদানের পরিমাণ লিখুন।
                </div>
              )}
            </div>
          </div>

          {/* Step 3: Payment Verification (UTR / Transaction ID Submission) */}
          <div className="border-t border-[#3a2029] pt-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#d6212d] text-xs font-bold text-white">
                  3
                </span>
                <h3 className="text-lg text-[#f4e8d6]">Submit UTR / Transaction ID · পেমেন্ট যাচাই</h3>
              </div>
              <button
                type="button"
                onClick={() => setLookupOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#e6b250] underline-offset-4 hover:underline"
              >
                <Search className="h-3.5 w-3.5" />
                {lookupOpen ? 'Hide status check' : 'Check Payment Status'}
              </button>
            </div>

            <form onSubmit={(e) => void handleSubmitUtr(e)} className="grid gap-3 sm:grid-cols-12">
              <label className="sm:col-span-5">
                UTR / UPI Transaction ID *
                <input
                  type="text"
                  maxLength={35}
                  data-testid="donation-utr-input"
                  value={utrInput}
                  onChange={(e) => setUtrInput(e.target.value)}
                  placeholder="যেমন: 434719283746 (১২ সংখ্যা)"
                />
              </label>

              <label className="sm:col-span-3">
                Payment App
                <select
                  value={paymentApp}
                  onChange={(e) => setPaymentApp(e.target.value as PaymentApp)}
                >
                  <option value="upi_qr">UPI QR Scan</option>
                  <option value="gpay">Google Pay</option>
                  <option value="phonepe">PhonePe</option>
                  <option value="paytm">Paytm</option>
                  <option value="bhim">BHIM</option>
                  <option value="other">Other UPI App</option>
                </select>
              </label>

              <div className="flex items-end sm:col-span-4">
                <button
                  type="submit"
                  disabled={submitting}
                  data-testid="submit-utr-btn"
                  className="btn solid w-full justify-center"
                >
                  <HeartHandshake className="h-4 w-4" />
                  {submitting ? 'Submitting…' : 'Submit UTR'}
                </button>
              </div>
            </form>

            {submitError && (
              <p className="err mt-2" role="alert">
                {submitError}
              </p>
            )}

            {receipt && (
              <div
                data-testid="donation-receipt-card"
                className="mt-4 rounded-2xl border border-amber-400/35 bg-[#0b0608]/90 p-4 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong className="text-sm text-[#f4e8d6]">
                    Receipt Reference: <span className="font-mono text-[#e6b250]">{receipt.referenceCode}</span>
                  </strong>
                  {renderStatusBadge(receipt.status)}
                </div>
                <p className="text-xs text-[#b9a495]">
                  Amount: <strong className="text-[#f4e8d6]">₹{receipt.amount.toLocaleString('en-IN')}</strong> · UTR:{' '}
                  <span className="font-mono text-[#f4e8d6]">{receipt.utr}</span> · Submitted:{' '}
                  {formatIstTime(receipt.createdAt)}
                </p>
                <p className="text-xs text-amber-200/90">
                  আপনার UTR জমা হয়েছে এবং বর্তমানে যাচাই অপেক্ষমাণ (Pending Verification) অবস্থায় আছে। মন্দির প্রশাসক UPI স্টেটমেন্ট মিলিয়ে দেখার পর এটি Verified হিসেবে নিশ্চিত হবে।
                </p>
              </div>
            )}

            {lookupOpen && (
              <div className="mt-4 rounded-2xl border border-[#3a2029] bg-[#0b0608]/80 p-4 space-y-3">
                <p className="text-xs font-semibold tracking-wider text-[#e6b250] uppercase">
                  Verify Your Donation Status · অনুদানের অবস্থা দেখুন
                </p>
                <form onSubmit={(e) => void handleLookup(e)} className="grid gap-3 sm:grid-cols-12">
                  <input
                    type="text"
                    className="sm:col-span-4"
                    value={lookupRef}
                    onChange={(e) => setLookupRef(e.target.value)}
                    placeholder="Reference ID (e.g. BKM-...)"
                  />
                  <input
                    type="text"
                    className="sm:col-span-5"
                    value={lookupUtr}
                    onChange={(e) => setLookupUtr(e.target.value)}
                    placeholder="UTR / Transaction ID"
                  />
                  <button
                    type="submit"
                    disabled={lookupBusy}
                    className="btn small justify-center sm:col-span-3"
                  >
                    {lookupBusy ? 'Checking…' : 'Check Status'}
                  </button>
                </form>
                {lookupError && <p className="err">{lookupError}</p>}
                {lookupResult && (
                  <div className="rounded-xl border border-[#3a2029] bg-[#150b0f] p-3 text-xs space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono font-bold text-[#e6b250]">{lookupResult.referenceCode}</span>
                      {renderStatusBadge(lookupResult.status)}
                    </div>
                    <p className="text-[#b9a495]">
                      Amount: <strong className="text-[#f4e8d6]">₹{lookupResult.amount.toLocaleString('en-IN')}</strong> ·
                      Submitted: {formatIstTime(lookupResult.createdAt)}
                      {lookupResult.verifiedAt ? ` · Verified: ${formatIstTime(lookupResult.verifiedAt)}` : ''}
                    </p>
                    {lookupResult.status === 'failed' && lookupResult.rejectionReason && (
                      <p className="text-rose-300">Reason: {lookupResult.rejectionReason}</p>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
