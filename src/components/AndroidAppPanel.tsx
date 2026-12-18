import { CheckCircle2, Smartphone, Terminal, Layers, ShieldCheck } from 'lucide-react';
import { useSiteData } from '@/hooks/useSiteData';

export function AndroidAppPanel() {
  const { logo } = useSiteData();
  return (
    <>
      <div>
        <p className="text-xs font-bold uppercase tracking-[.25em] text-orange-600">Mobile & APK</p>
        <h1 className="mt-2 text-4xl font-black tracking-tight">Android Application</h1>
        <p className="mt-2 text-stone-500">
          Capacitor Android project configuration, icons, splash screen, and APK export setup.
        </p>
      </div>

      <section className="mt-8 grid gap-4 sm:grid-cols-2">
        <div className="rounded-3xl border border-stone-200 bg-white p-6">
          <div className="flex items-center gap-2 text-lg font-bold">
            <Smartphone size={19} className="text-orange-600" /> App configuration
          </div>
          <dl className="mt-4 grid gap-2 text-sm">
            <div className="flex justify-between border-b border-stone-100 pb-2">
              <dt className="text-stone-500">Package ID</dt>
              <dd className="font-mono font-semibold">com.jiaganj.burikalimata</dd>
            </div>
            <div className="flex justify-between border-b border-stone-100 pb-2">
              <dt className="text-stone-500">App Name</dt>
              <dd className="font-semibold">Buri Kali Mata</dd>
            </div>
            <div className="flex justify-between border-b border-stone-100 pb-2">
              <dt className="text-stone-500">Splash Theme</dt>
              <dd className="font-semibold">#0b0608 (Dark Temple)</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-stone-500">Back Navigation</dt>
              <dd className="font-semibold text-emerald-700">Modal-aware + Double-back exit</dd>
            </div>
          </dl>
        </div>

        <div className="rounded-3xl border border-stone-200 bg-white p-6">
          <div className="flex items-center gap-2 text-lg font-bold">
            <Layers size={19} className="text-orange-600" /> Launcher Icon & Splash
          </div>
          <div className="mt-4 flex items-center gap-4">
            <img
              src={logo}
              alt="Unified App Logo"
              className="h-16 w-16 rounded-2xl border border-stone-200 object-cover"
            />
            <img
              src="/maskable-512.png"
              alt="Packaged Adaptive Launcher Icon"
              className="h-16 w-16 rounded-full border border-stone-200 object-cover"
            />
            <div className="text-xs text-stone-500">
              <p className="font-semibold text-stone-800">All mipmap densities generated</p>
              <p className="mt-1">In-app logos sync automatically from Photos &amp; logo. Native APK mipmaps include mdpi–xxxhdpi + splash screens.</p>
            </div>
          </div>
        </div>
      </section>

      <section className="mt-6 rounded-3xl border border-stone-200 bg-white p-6">
        <h2 className="flex items-center gap-2 text-lg font-bold">
          <ShieldCheck size={19} className="text-orange-600" /> Mobile features included
        </h2>
        <ul className="mt-4 grid gap-2 text-sm text-stone-600 sm:grid-cols-2">
          <li className="flex items-center gap-2"><CheckCircle2 size={16} className="text-emerald-600" /> Full-screen edge-to-edge safe-area layout</li>
          <li className="flex items-center gap-2"><CheckCircle2 size={16} className="text-emerald-600" /> Native Android hardware back button handling</li>
          <li className="flex items-center gap-2"><CheckCircle2 size={16} className="text-emerald-600" /> Offline indicator & Workbox asset caching</li>
          <li className="flex items-center gap-2"><CheckCircle2 size={16} className="text-emerald-600" /> Dark status bar (#0b0608) & custom splash</li>
        </ul>
      </section>

      <section className="mt-6 rounded-3xl border border-stone-200 bg-white p-6">
        <h2 className="flex items-center gap-2 text-lg font-bold">
          <Terminal size={19} className="text-orange-600" /> Build downloadable APK
        </h2>
        <p className="mt-1 text-sm text-stone-500">
          This cloud container does not include Android SDK/Gradle binaries, so run these commands locally or trigger the included GitHub Actions workflow (<code>.github/workflows/build-android-apk.yml</code>) to export your signed/debug APK:
        </p>
        <pre className="mt-4 overflow-x-auto rounded-2xl bg-stone-900 p-4 text-xs text-stone-100">
{`npm install
VITE_API_BASE_URL="https://YOUR_HOSTED_HTTPS_URL" npm run android:sync
cd android && ./gradlew assembleDebug
# Output APK: android/app/build/outputs/apk/debug/app-debug.apk`}
        </pre>
      </section>
    </>
  );
}
