import { useEffect, useState } from 'react';
import { useSiteData } from '@/hooks/useSiteData';
import { useCountdown } from '@/hooks/useCountdown';
import { useToast, Toast } from '@/hooks/useToast';
import { Embers } from '@/components/Embers';
import { Diyas } from '@/components/Diyas';
import { TempleMap } from '@/components/TempleMap';
import { Gallery } from '@/components/Gallery';
import { FeedbackForm } from '@/components/FeedbackForm';
import { AdminPanel } from '@/components/AdminPanel';
import { OurOffice } from '@/components/OurOffice';
import { SocialUpdates } from '@/components/SocialUpdates';
import { PWAInstallButton } from '@/components/PWAInstallButton';
import { LiveClockBanner } from '@/components/LiveClockBanner';
import { PanjikaSection } from '@/components/PanjikaSection';
import { DonationSection } from '@/components/DonationSection';
import { useFestivalCalendar, type AutomatedFestivalItemDto } from '@/hooks/useFestivalCalendar';
import { safeUrl, MAPQ, DEFAULT_CONFIG, parseVideoUrl, resolveTempleLogo } from '@/lib/constants';
import type { SiteConfig } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { LogOut, UserCircle } from 'lucide-react';

const SOCIAL_NAMES: Record<string, string> = {
  facebook: 'Facebook',
  youtube: 'YouTube',
  instagram: 'Instagram',
  whatsapp: 'WhatsApp',
  telegram: 'Telegram',
  x: 'X',
};

function AmavasyaCard({
  config,
  autoAmavasya,
  autoUpdateEnabled,
}: {
  config: SiteConfig;
  autoAmavasya?: AutomatedFestivalItemDto | null;
  autoUpdateEnabled?: boolean;
}) {
  const a = config.amavasya;
  const configStart = a.date ? new Date(a.date + 'T00:00:00+05:30').getTime() : NaN;
  const configEnd = !isNaN(configStart) ? configStart + 86400000 : NaN;
  const configIsActive = Boolean(a.date && !isNaN(configEnd) && Date.now() < configEnd);

  const effectiveDate = configIsActive ? a.date : autoUpdateEnabled && autoAmavasya ? autoAmavasya.date : '';
  const effectiveTime = configIsActive
    ? a.time
    : autoUpdateEnabled && autoAmavasya
      ? autoAmavasya.pujaTimeIst
      : a.time;
  const effectiveTitle = configIsActive
    ? 'অমাবস্যা পূজা'
    : autoAmavasya?.titleBn || 'অমাবস্যা পূজা';
  const effectiveNote = configIsActive
    ? a.note
    : autoAmavasya
      ? `${autoAmavasya.bengaliDateFull ? `${autoAmavasya.bengaliDateFull} · ` : ''}${autoAmavasya.pakshaBn} ${autoAmavasya.tithiBn} · ${autoAmavasya.description}`
      : a.note;

  const start = effectiveDate ? new Date(effectiveDate + 'T00:00:00+05:30').getTime() : NaN;
  const end = start + 86400000;

  if (!effectiveDate || isNaN(start) || Date.now() >= end) return null;

  const days = Math.floor((start - Date.now()) / 86400000) + (Date.now() < start ? 1 : 0);
  const dayLabel = Date.now() >= start ? 'Today' : days <= 1 ? 'Tomorrow' : `In ${days} days`;
  const dateStr = new Date(start + 43200000).toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  });

  return (
    <div className="amav scroll-in">
      <div>
        <span className="eyebrow">{dayLabel}</span>
        <h2>{effectiveTitle}</h2>
        <p className="sub">{effectiveNote}</p>
      </div>
      <dl className="amfacts">
        <div>
          <dt>Date</dt>
          <dd>{dateStr}</dd>
        </div>
        <div>
          <dt>Puja starts</dt>
          <dd>{effectiveTime}</dd>
        </div>
        <div>
          <dt>Main priest</dt>
          <dd>{config.priest}</dd>
        </div>
        <div>
          <dt>Assistant priest</dt>
          <dd>{config.assistant}</dd>
        </div>
      </dl>
    </div>
  );
}

export default function App() {
  const { config, logo, gallery, loading, saveConfig, saveLogo, deleteLogo } = useSiteData();
  const { settings: festivalSettings, calendar: festivalCalendar } = useFestivalCalendar();

  const configuredPujaIso = config.pujaAt.length === 16 ? `${config.pujaAt}:00+05:30` : config.pujaAt;
  const configuredPujaTime = new Date(configuredPujaIso).getTime();
  const configuredPujaIsFuture = !isNaN(configuredPujaTime) && configuredPujaTime > Date.now();
  const useAutoMajorPuja =
    festivalSettings.autoUpdateEnabled &&
    Boolean(festivalCalendar?.nextMajorPuja) &&
    !configuredPujaIsFuture;

  const activePujaTarget = useAutoMajorPuja
    ? festivalCalendar!.nextMajorPuja!.targetIsoIst
    : configuredPujaIsFuture
      ? config.pujaAt
      : '';
  const activePujaLabel = useAutoMajorPuja
    ? `Upcoming Major Puja · পরবর্তী মহাপূজা`
    : config.pujaLabel;
  const activePujaHeading = useAutoMajorPuja
    ? `${festivalCalendar!.nextMajorPuja!.titleBn} · ${festivalCalendar!.nextMajorPuja!.englishDateFormatted}`
    : 'কালী পূজা · রবিবার, ৮ নভেম্বর ২০২৬';
  const activePujaSubtext = useAutoMajorPuja
    ? `${festivalCalendar!.nextMajorPuja!.pakshaBn} ${festivalCalendar!.nextMajorPuja!.tithiBn} (${festivalCalendar!.nextMajorPuja!.pujaTimeIst} IST) — ${festivalCalendar!.nextMajorPuja!.description}`
    : 'Kali Puja is held on the Kartik Amavasya night, the same night as Diwali. Main worship is at midnight (Nishita Kaal). Confirm the exact hour with the temple committee or your local panjika.';

  const countdown = useCountdown(activePujaTarget);
  const { msg, show, toast } = useToast();
  const [adminOpen, setAdminOpen] = useState(false);
  const { user, profile, authKind, signOut } = useAuth();
  const isVerifiedAdmin = authKind === 'admin' && Boolean(profile && ['admin', 'owner'].includes(profile.role));

  const isStaleDefaultNotice =
    Boolean(config.notice) && /10\s+October\s+2026/i.test(config.notice);
  const effectiveNotice =
    isStaleDefaultNotice && festivalSettings.autoUpdateEnabled
      ? festivalCalendar?.upcomingBanner
        ? `${festivalCalendar.upcomingBanner.titleBn} · ${festivalCalendar.upcomingBanner.bannerHeadline} (${festivalCalendar.upcomingBanner.pujaTimeIst} IST). Everyone is welcome. জয় মা!`
        : ''
      : config.notice;

  useEffect(() => {
    if (adminOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
  }, [adminOpen]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAdminOpen(false);
    };
    const onBack = (e: Event) => {
      if (adminOpen) {
        e.preventDefault();
        setAdminOpen(false);
      }
    };
    document.addEventListener('keydown', onKey);
    window.addEventListener('bkm:android-back', onBack);
    return () => {
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('bkm:android-back', onBack);
    };
  }, [adminOpen]);

  const logoSrc = resolveTempleLogo(logo);
  const mapUrl = safeUrl(config.mapUrl) || DEFAULT_CONFIG.mapUrl;
  const vids = config.videos.filter((v) => safeUrl(v.url));
  const aboutParagraphs = config.about.split(/\n\s*\n/).filter((p) => p.trim());

  const copyEmail = () => {
    navigator.clipboard.writeText(config.email).then(() => toast('Email copied')).catch(() => {});
  };

  const copyPhone = () => {
    if (!config.phone) return;
    navigator.clipboard.writeText(config.phone).then(() => toast('Mobile number copied')).catch(() => {});
  };

  const pad = (n: number) => String(n).padStart(2, '0');

  return (
    <>
      {effectiveNotice && (
        <div className="notice">{effectiveNotice}</div>
      )}

      <nav className="top">
        <div className="wrap">
          <a className="brand" href="#top">
            {logoSrc && <img src={logoSrc} alt="Shri Shri Buri Kali Mata logo" />}
            <span>Buri Kali Mata</span>
          </a>
          <div className="links">
            <a href="#panjika">পঞ্জিকা</a>
            <a href="#about">পরিচয়</a>
            <a href="#visit">আসুন</a>
            <a href="#gallery">ছবি</a>
            <a href="#videos">ভিডিও</a>
            <a href="#donate">দান</a>
            <a href="#connect">যোগাযোগ</a>
            <a href="#feedback">মতামত</a>
          </div>
          <div className="nav-auth">
            <PWAInstallButton compact />
            {user ? (
              <>
                <a href={isVerifiedAdmin ? '/admin' : '/account'} className="signin-btn">
                  {profile?.avatar_url ? (
                    <img src={profile.avatar_url} alt="" className="signin-avatar" />
                  ) : (
                    <UserCircle size={18} />
                  )}
                  <span>{isVerifiedAdmin ? 'Admin Panel' : profile?.full_name || profile?.email || 'Account'}</span>
                </a>
                {!isVerifiedAdmin && (
                  <a
                    href="/login"
                    data-testid="nav-admin-link"
                    className="inline-flex items-center rounded-full border border-[#e6b250]/45 px-2.5 py-1 text-xs font-semibold text-[#e6b250] transition hover:bg-[#e6b250]/15"
                  >
                    Admin
                  </a>
                )}
                <button onClick={() => void signOut()} className="signin-btn signin-logout" aria-label="Sign out">
                  <LogOut size={16} />
                </button>
              </>
            ) : (
              <>
                <a href="/user-login" className="signin-btn" data-testid="nav-user-signin">
                  <UserCircle size={17} />
                  <span>Sign in</span>
                </a>
                <a
                  href="/login"
                  data-testid="nav-admin-link"
                  className="inline-flex items-center rounded-full border border-[#e6b250]/45 px-2.5 py-1 text-xs font-semibold text-[#e6b250] transition hover:bg-[#e6b250]/15"
                >
                  Admin
                </a>
              </>
            )}
          </div>
        </div>
      </nav>

      <main id="top">
        <div className="wrap">
          {/* Hero */}
          <header className="hero">
            <Embers />
            <div className="copy">
              <span className="eyebrow">Jiaganj · Murshidabad · West Bengal</span>
              <h1>
                শ্রী শ্রী <em>বুড়ি কালী</em> মাতা
              </h1>
              <div className="latin">Shri Shri Buri Kali Mata</div>
              <p className="lead">{config.lead}</p>
              <div className="cta">
                <a className="btn solid" href="#visit">Find the temple</a>
                <a className="btn" href="#feedback">Share your thoughts</a>
              </div>
            </div>
            <div className="sigil">
              <div className="disc">
                {logoSrc && <img src={logoSrc} alt="Idol of Shri Shri Buri Kali Mata inside the temple" />}
              </div>
            </div>
          </header>

          {/* Live IST Clock & Today's Bangla Panjika Summary */}
          <LiveClockBanner
            variant="public"
            onOpenPanjika={() => document.getElementById('panjika')?.scrollIntoView({ behavior: 'smooth' })}
          />

          {/* Amavasya */}
          <AmavasyaCard
            config={config}
            autoAmavasya={festivalCalendar?.nextAmavasya}
            autoUpdateEnabled={festivalSettings.autoUpdateEnabled}
          />

          {/* Countdown */}
          {countdown.valid && (
            <div className="puja scroll-in">
              <div>
                <span className="eyebrow">{activePujaLabel}</span>
                <h2>{activePujaHeading}</h2>
                <p className="sub">{activePujaSubtext}</p>
              </div>
              <div className="clock" role="timer" aria-label="Time left until upcoming Puja">
                <div>
                  <b>{countdown.d}</b>
                  <small>দিন</small>
                </div>
                <div>
                  <b>{pad(countdown.h)}</b>
                  <small>ঘণ্টা</small>
                </div>
                <div>
                  <b>{pad(countdown.m)}</b>
                  <small>মিনিট</small>
                </div>
                <div>
                  <b>{pad(countdown.s)}</b>
                  <small>সেকেন্ড</small>
                </div>
              </div>
            </div>
          )}

          {/* Smart Bangla Panjika & Calendar */}
          <section id="panjika">
            <div className="head scroll-in">
              <span className="eyebrow">Smart Bangla Panjika · জিয়াগঞ্জ</span>
              <h2>আজকের বাংলা পঞ্জিকা ও ক্যালেন্ডার</h2>
              <p>পশ্চিমবঙ্গ পঞ্জিকা ও জ্যোতির্বৈজ্ঞানিক নিয়ম অনুযায়ী প্রতিদিন স্বয়ংক্রিয়ভাবে আপডেট হওয়া বাংলা তারিখ, তিথি, নক্ষত্র, সূর্যোদয়-সূর্যাস্ত ও আসন্ন পূজার তালিকা।</p>
            </div>
            <div className="scroll-in">
              <PanjikaSection compact />
            </div>
          </section>

          {/* About */}
          <section id="about">
            <div className="head scroll-in">
              <span className="eyebrow">About the Mother</span>
              <h2>বুড়িকালিকা মাতা, আমাদের বুড়ি মা</h2>
            </div>
            <div className="about scroll-in">
              <div style={{ display: 'grid', gap: '1.4rem', alignContent: 'start', minWidth: 0 }}>
                <div className="text">
                  {aboutParagraphs.map((p, i) => (
                    <p key={i}>{p.trim()}</p>
                  ))}
                </div>
                <div className="card priests">
                  <span className="eyebrow">Our priests · আমাদের পুরোহিত</span>
                  <div className="pr">
                    <b>{config.priest}</b>
                    <small>Main priest · প্রধান পুরোহিত</small>
                  </div>
                  <div className="pr">
                    <b>{config.assistant}</b>
                    <small>Assistant priest · সহকারী পুরোহিত</small>
                  </div>
                </div>
              </div>
              <div className="mantra">
                <span className="eyebrow">Kali Beej Mantra</span>
                <div className="m">ওঁ ক্রীং কালিকায়ৈ নমঃ</div>
                <small>Light a lamp for the Mother. Tap a diya.</small>
                <Diyas />
              </div>
            </div>
          </section>

          {/* Visit */}
          <section id="visit">
            <div className="head scroll-in">
              <span className="eyebrow">Visit</span>
              <h2>জিয়াগঞ্জে আমাদের মন্দির</h2>
              <p>The temple is in Jiaganj, on the Bhagirathi river in Murshidabad district.</p>
            </div>
            <div className="visit scroll-in">
              <div className="card">
                <h3>Temple timings · মন্দিরের সময়</h3>
                <div className="hours-badge">
                  <div className="hours-time">
                    <span className="hours-open">{config.templeHours.open}</span>
                    <span className="hours-sep">—</span>
                    <span className="hours-close">{config.templeHours.close}</span>
                  </div>
                  <span className="hours-label">Open daily · প্রতিদিন খোলা</span>
                </div>
                {config.templeHours.note && (
                  <p className="hours-note">{config.templeHours.note}</p>
                )}
              </div>
              <div className="card">
                <h3>Getting here</h3>
                <dl className="facts">
                  <div>
                    <dt>Town</dt>
                    <dd>Jiaganj (old name Baluchar), Jiaganj Azimganj Municipality</dd>
                  </div>
                  <div>
                    <dt>PIN</dt>
                    <dd>742123</dd>
                  </div>
                  <div>
                    <dt>Coordinates</dt>
                    <dd>Town centre about 24.23° N, 88.27° E</dd>
                  </div>
                  <div>
                    <dt>By train</dt>
                    <dd>Jiaganj railway station is in town.</dd>
                  </div>
                  <div>
                    <dt>By road</dt>
                    <dd>Connected to Lalbagh, Berhampore, Lalgola and Bhagabangola.</dd>
                  </div>
                  <div>
                    <dt>Address</dt>
                    <dd>{config.address}</dd>
                  </div>
                </dl>
              </div>
              <div className="card mapcard">
                <TempleMap />
                <div className="actions">
                  <a className="btn solid small" target="_blank" rel="noopener noreferrer" href={mapUrl}>
                    Open in Google Maps
                  </a>
                  <a
                    className="btn small"
                    target="_blank"
                    rel="noopener noreferrer"
                    href={`https://www.google.com/maps/dir/?api=1&destination=${MAPQ}`}
                  >
                    Get directions
                  </a>
                </div>
                <small>Schematic only, not to scale. Use Google Maps for the exact route.</small>
              </div>
            </div>
            <div className="near scroll-in">
              {config.near.map((x, i) => (
                <div key={i} className="card">
                  <h3>{x.t}</h3>
                  <p>{x.p || ''}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Gallery */}
          <section id="gallery">
            <div className="head scroll-in">
              <span className="eyebrow">Gallery</span>
              <h2>মায়ের ছবি</h2>
              <p>Photos from the temple and our celebrations. Tap a photo to enlarge.</p>
            </div>
            <div className="scroll-in">
              {loading ? (
                <div className="ggrid">
                  <div className="empty">Loading photos...</div>
                </div>
              ) : (
                <Gallery items={gallery} />
              )}
            </div>
          </section>

          {/* Videos */}
          <section id="videos">
            <div className="head scroll-in">
              <span className="eyebrow">Videos</span>
              <h2>পূজার ভিডিও</h2>
              <p>Aarti, procession and celebrations. Play them right here on the page.</p>
            </div>
            <div className="vgrid scroll-in">
              {vids.length === 0 ? (
                <div className="empty">Videos from our puja and aarti will appear here soon.</div>
              ) : (
                vids.map((v, i) => {
                  const embed = parseVideoUrl(v.url);
                  if (!embed) return null;
                  return (
                    <div key={i} className="vcard">
                      {embed.isEmbeddable ? (
                        <div className="vframe">
                          <iframe
                            src={embed.embedUrl}
                            title={v.title || 'Temple video'}
                            loading="lazy"
                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                            allowFullScreen
                            referrerPolicy="strict-origin-when-cross-origin"
                          />
                        </div>
                      ) : (
                        <a className="vthumb" href={embed.watchUrl} target="_blank" rel="noopener noreferrer">
                          <i />
                        </a>
                      )}
                      <div className="meta">
                        <b>{v.title || 'Video'}</b>
                        <span>Watch on {embed.host}</span>
                        <a className="btn small" href={embed.watchUrl} target="_blank" rel="noopener noreferrer">
                          Open in new tab
                        </a>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>

          {/* Online Donation */}
          <DonationSection idolFallbackSrc={logoSrc} onToast={toast} />

          {/* Connect + Feedback */}
          <section id="connect">
            <div className="head scroll-in">
              <span className="eyebrow">Connect</span>
              <h2>আমাদের সঙ্গে থাকুন</h2>
            </div>
            <div className="connect scroll-in">
              <div className="card">
                <h3>Write to the committee</h3>
                <p className="hint" style={{ marginTop: '0.5rem' }}>
                  Email us for puja bookings, donations, volunteering and questions.
                </p>
                <div className="mailrow">
                  <code>{config.email}</code>
                  <button className="btn small" type="button" onClick={copyEmail}>
                    Copy
                  </button>
                  <a className="btn small" href={`mailto:${config.email}`}>
                    Open mail app
                  </a>
                </div>
                {config.phone && (
                  <div className="mailrow" style={{ marginTop: '0.85rem' }} data-testid="contact-phone-row">
                    <code>{config.phone}</code>
                    <button className="btn small" type="button" onClick={copyPhone}>
                      Copy number
                    </button>
                    <a className="btn small" href={`tel:${config.phone.replace(/\s+/g, '')}`}>
                      Call / Mobile
                    </a>
                  </div>
                )}
                <div className="socials">
                  {Object.keys(SOCIAL_NAMES).map((k) => {
                    const u = safeUrl(config.social[k as keyof typeof config.social]);
                    if (!u) return null;
                    return (
                      <a key={k} href={u} target="_blank" rel="noopener noreferrer">
                        <i>{SOCIAL_NAMES[k][0]}</i>
                        {SOCIAL_NAMES[k]}
                      </a>
                    );
                  })}
                  {Object.values(config.social).every((v) => !safeUrl(v)) && (
                    <p className="hint">Our social pages will be linked here soon.</p>
                  )}
                </div>
              </div>
              <FeedbackForm config={config} />
            </div>
          </section>

          <SocialUpdates />
          <OurOffice />
        </div>
      </main>

      <footer>
        <div className="wrap">
          <div>
            <div className="jai">জয় মা বুড়ি কালী</div>
            <small>© {new Date().getFullYear()} Shri Shri Buri Kali Mata, Jiaganj, Murshidabad</small>
            <p className="mt-1 text-sm font-medium text-[#e6b250]" data-testid="official-footer-credit">
              This Website Is Made By Sri Sri Burikali Mata Officials
            </p>
            <p className="mt-1 text-xs text-[#b9a495]" data-testid="footer-contact-line">
              {config.phone ? (
                <>
                  Mobile: <a href={`tel:${config.phone.replace(/\s+/g, '')}`} className="text-[#f4e8d6] underline-offset-2 hover:underline">{config.phone}</a> ·{' '}
                </>
              ) : null}
              Email: <a href={`mailto:${config.email}`} className="text-[#f4e8d6] underline-offset-2 hover:underline">{config.email}</a>
            </p>
          </div>
          <div style={{ display: 'flex', gap: '1rem', alignItems: 'center', flexWrap: 'wrap' }}>
            <a className="linkbtn" href="/panjika">Bangla Panjika</a>
            <a className="linkbtn" href="/hours">Temple hours</a>
            <a className="linkbtn" href={isVerifiedAdmin ? '/admin' : '/login'}>
              Admin panel
            </a>
            {isVerifiedAdmin && (
              <button type="button" className="linkbtn" onClick={() => setAdminOpen(true)}>
                Quick edit
              </button>
            )}
          </div>
        </div>
      </footer>

      <Toast msg={msg} show={show} />

      <AdminPanel
        open={adminOpen}
        onClose={() => setAdminOpen(false)}
        config={config}
        logo={logo}
        gallery={gallery}
        onSaveConfig={saveConfig}
        onSaveLogo={saveLogo}
        onDeleteLogo={deleteLogo}
        toast={toast}
      />
    </>
  );
}
