import { ArrowLeft } from 'lucide-react';
import { LiveClockBanner } from '@/components/LiveClockBanner';
import { PanjikaSection } from '@/components/PanjikaSection';

export function PanjikaPage() {
  return (
    <div id="top" className="min-h-screen bg-[#0b0608] text-[#f4e8d6]">
      <nav className="top">
        <div className="wrap">
          <a className="brand" href="/">
            <img src="/1791452453929.png" alt="Shri Shri Buri Kali Mata" />
            <span>শ্রী শ্রী বুড়ি কালী মাতা · পঞ্জিকা</span>
          </a>
          <div className="nav-auth">
            <a href="/" className="btn small">
              <ArrowLeft className="h-4 w-4" /> মূল পাতায় ফিরুন
            </a>
          </div>
        </div>
      </nav>

      <main className="wrap py-8">
        <div className="head">
          <span className="eyebrow">West Bengal Smart Bangla Panjika · IST</span>
          <h1>জিয়াগঞ্জ শ্রীশ্রী বুড়ি কালী মাতা · স্মার্ট বাংলা পঞ্জিকা ও ক্যালেন্ডার</h1>
          <p>
            দৃকসিদ্ধান্ত ও সূর্যসিদ্ধান্ত জ্যোতির্বৈজ্ঞানিক নিয়মে জিয়াগঞ্জের (২৪.২৩° উ., ৮৮.২৭° পূ.) প্রতিদিনকার সঠিক বাংলা তারিখ,
            চন্দ্র তিথি, নক্ষত্র, যোগ, করণ, সূর্যোদয়-সূর্যাস্ত এবং অমাবস্যা ও কালী পূজার নির্ঘণ্ট।
          </p>
        </div>

        <LiveClockBanner variant="public" />
        <PanjikaSection />
      </main>
    </div>
  );
}
