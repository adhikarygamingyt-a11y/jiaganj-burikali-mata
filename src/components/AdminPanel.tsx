import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { FeedbackEntry, SiteConfig, GalleryItem } from '@/lib/supabase';
import { ADMIN_EMAILS, safeUrl, shrinkImage, MAPQ, DEFAULT_CONFIG } from '@/lib/constants';

type TabName = 'site' | 'contact' | 'photos' | 'videos' | 'near' | 'about' | 'inbox';

interface AdminPanelProps {
  open: boolean;
  onClose: () => void;
  config: SiteConfig;
  logo: string;
  gallery: GalleryItem[];
  onSaveConfig: (cfg: SiteConfig) => Promise<void>;
  onSaveLogo: (data: string) => Promise<void>;
  onDeleteLogo: () => Promise<void>;
  toast: (msg: string) => void;
}

export function AdminPanel({
  open,
  onClose,
  config,
  logo,
  gallery,
  onSaveConfig,
  onSaveLogo,
  onDeleteLogo,
  toast,
}: AdminPanelProps) {
  const [authChecked, setAuthChecked] = useState(false);
  const [userEmail, setUserEmail] = useState('');
  const [isAdmin, setIsAdmin] = useState(false);
  const [loginErr, setLoginErr] = useState('');
  const [activeTab, setActiveTab] = useState<TabName>('site');
  const [saveNote, setSaveNote] = useState('');

  // form state
  const [formData, setFormData] = useState<SiteConfig>(config);
  const [nearList, setNearList] = useState(config.near);
  const [videoList, setVideoList] = useState(config.videos);
  const [inbox, setInbox] = useState<FeedbackEntry[]>([]);
  const [photoStatus, setPhotoStatus] = useState('');
  const [logoPreview, setLogoPreview] = useState(logo);

  useEffect(() => {
    if (open) {
      setFormData(config);
      setNearList(config.near);
      setVideoList(config.videos);
      setLogoPreview(logo);
    }
  }, [open, config, logo]);

  // Check auth state
  useEffect(() => {
    if (!open) return;
    (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.user?.email) {
        const email = session.user.email.toLowerCase();
        setUserEmail(email);
        if (ADMIN_EMAILS.includes(email)) {
          setIsAdmin(true);
          setLoginErr('');
        }
      }
      setAuthChecked(true);
    })();

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      (async () => {
        if (session?.user?.email) {
          const email = session.user.email.toLowerCase();
          setUserEmail(email);
          if (ADMIN_EMAILS.includes(email)) {
            setIsAdmin(true);
            setLoginErr('');
          } else {
            setIsAdmin(false);
          }
        } else {
          setUserEmail('');
          setIsAdmin(false);
        }
      })();
    });

    return () => sub.subscription.unsubscribe();
  }, [open]);

  // Load inbox when tab is inbox
  useEffect(() => {
    if (activeTab !== 'inbox' || !isAdmin) return;
    (async () => {
      const { data } = await supabase
        .from('feedback')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100);
      if (data) setInbox(data as FeedbackEntry[]);
    })();
  }, [activeTab, isAdmin]);

  const handleSignIn = async (email: string, password: string) => {
    setLoginErr('Signing in...');
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      setLoginErr(error.message);
    } else {
      setLoginErr('');
    }
  };

  const handleSignUp = async (email: string, password: string) => {
    setLoginErr('Creating account...');
    const { error } = await supabase.auth.signUp({ email, password });
    if (error) {
      setLoginErr(error.message);
    } else {
      setLoginErr('Account created. If your email is on the admin list, you can now sign in.');
    }
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    setIsAdmin(false);
    setUserEmail('');
  };

  const handleSave = async () => {
    const newConfig: SiteConfig = {
      ...formData,
      near: nearList.filter((v) => v.t.trim()),
      videos: videoList
        .filter((v) => safeUrl(v.url))
        .map((v) => ({ title: v.title.slice(0, 120), url: safeUrl(v.url) })),
    };
    try {
      await onSaveConfig(newConfig);
      setSaveNote('Saved. Every visitor now sees these changes.');
      toast('Saved for all visitors');
    } catch {
      setSaveNote('Could not save to the database. Check your permissions.');
      toast('Save failed');
    }
  };

  const handleLogoChange = async (file: File) => {
    try {
      const data = await shrinkImage(file, 640, 0.85);
      await onSaveLogo(data);
      setLogoPreview(data);
      toast('Logo updated');
    } catch {
      toast('Could not update logo');
    }
  };

  const handleLogoReset = async () => {
    try {
      await onDeleteLogo();
      setLogoPreview('');
      toast('Logo reset');
    } catch {
      toast('Could not reset logo');
    }
  };

  const handlePhotoUpload = async (files: FileList, caption: string) => {
    const fileArr = Array.from(files);
    if (!fileArr.length) return;
    setPhotoStatus('Uploading...');
    let n = 0;
    for (const f of fileArr) {
      setPhotoStatus(`Uploading ${n + 1} of ${fileArr.length}...`);
      try {
        const data = await shrinkImage(f, 1200, 0.78);
        const { error } = await supabase
          .from('gallery')
          .insert([{ title: caption.slice(0, 100), data, created_at: Date.now() }]);
        if (error) throw error;
        n++;
      } catch {
        setPhotoStatus(`Could not upload ${f.name}.`);
        return;
      }
    }
    setPhotoStatus(`${n} photo${n === 1 ? '' : 's'} added.`);
    toast('Photos uploaded');
  };

  const handleDeletePhoto = async (id: string) => {
    const { error } = await supabase.from('gallery').delete().eq('id', id);
    if (error) {
      toast('Could not delete');
    } else {
      toast('Photo deleted');
    }
  };

  const handleUpdateCaption = async (id: string, title: string) => {
    const { error } = await supabase.from('gallery').update({ title }).eq('id', id);
    if (error) toast('Could not save caption');
    else toast('Caption saved');
  };

  const handleDeleteFeedback = async (id: string) => {
    const { error } = await supabase.from('feedback').delete().eq('id', id);
    if (error) toast('Could not delete');
    else {
      setInbox((prev) => prev.filter((f) => f.id !== id));
      toast('Deleted');
    }
  };

  if (!open) return null;

  const update = <K extends keyof SiteConfig>(key: K, value: SiteConfig[K]) => {
    setFormData((prev) => ({ ...prev, [key]: value }));
  };

  return (
    <div className="admin-overlay" role="dialog" aria-modal="true" aria-label="Admin panel">
      <div className="shell">
        <div className="adtop">
          <h2>Admin panel</h2>
          <button className="btn small" type="button" onClick={onClose}>Close</button>
        </div>

        {!isAdmin && (
          <div className="card" id="loginBox">
            <div className="verify">
              <h3>Admin login</h3>
              <p className="hint">
                Sign in with an admin email to edit the website. If you don't have an account yet,
                create one with an email on the admin list.
              </p>
              <LoginBox onSignIn={handleSignIn} onSignUp={handleSignUp} err={loginErr} />
              {authChecked && userEmail && !ADMIN_EMAILS.includes(userEmail) && (
                <p className="err">This account ({userEmail}) is not on the admin list.</p>
              )}
            </div>
          </div>
        )}

        {isAdmin && (
          <div id="dash" className="pane">
            <div className="tabs" role="tablist">
              {([
                ['site', 'Notice & puja'],
                ['contact', 'Contact & social'],
                ['photos', 'Photos & logo'],
                ['videos', 'Videos'],
                ['near', 'Nearby places'],
                ['about', 'About text'],
                ['inbox', 'Feedback inbox'],
              ] as [TabName, string][]).map(([tab, label]) => (
                <button
                  key={tab}
                  role="tab"
                  aria-selected={activeTab === tab}
                  onClick={() => setActiveTab(tab)}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="note">{saveNote}</div>

            {activeTab === 'site' && (
              <>
                <div className="pane card">
                  <h3>Temple timings · মন্দিরের সময়</h3>
                  <div className="row2">
                    <label>
                      Opening time
                      <input
                        placeholder="5:00 AM"
                        value={formData.templeHours.open}
                        onChange={(e) => update('templeHours', { ...formData.templeHours, open: e.target.value })}
                      />
                    </label>
                    <label>
                      Closing time
                      <input
                        placeholder="9:00 PM"
                        value={formData.templeHours.close}
                        onChange={(e) => update('templeHours', { ...formData.templeHours, close: e.target.value })}
                      />
                    </label>
                  </div>
                  <label>
                    Note (aarti times, special days, etc.)
                    <textarea
                      style={{ minHeight: '60px' }}
                      value={formData.templeHours.note}
                      onChange={(e) => update('templeHours', { ...formData.templeHours, note: e.target.value })}
                    />
                  </label>
                </div>
                <div className="pane card">
                  <label>
                    Hero welcome text
                    <textarea
                      style={{ minHeight: '80px' }}
                      value={formData.lead}
                      onChange={(e) => update('lead', e.target.value)}
                    />
                  </label>
                  <label>
                    Top notice (leave empty to hide)
                    <textarea
                      style={{ minHeight: '70px' }}
                      value={formData.notice}
                      onChange={(e) => update('notice', e.target.value)}
                    />
                  </label>
                  <div className="row2">
                    <label>
                      Countdown label
                      <input value={formData.pujaLabel} onChange={(e) => update('pujaLabel', e.target.value)} />
                    </label>
                    <label>
                      Countdown time (IST)
                      <input
                        type="datetime-local"
                        value={formData.pujaAt.slice(0, 16)}
                        onChange={(e) => update('pujaAt', e.target.value)}
                      />
                    </label>
                  </div>
                </div>
                <div className="pane card">
                  <label>
                    Amavasya / special puja date (card hides itself after this day)
                    <input
                      type="date"
                      value={formData.amavasya.date}
                      onChange={(e) => update('amavasya', { ...formData.amavasya, date: e.target.value })}
                    />
                  </label>
                  <div className="row2">
                    <label>
                      Puja start time
                      <input
                        value={formData.amavasya.time}
                        onChange={(e) => update('amavasya', { ...formData.amavasya, time: e.target.value })}
                      />
                    </label>
                    <label>
                      Main priest
                      <input value={formData.priest} onChange={(e) => update('priest', e.target.value)} />
                    </label>
                    <label>
                      Assistant priest
                      <input value={formData.assistant} onChange={(e) => update('assistant', e.target.value)} />
                    </label>
                  </div>
                  <label>
                    Short note on the puja card
                    <textarea
                      style={{ minHeight: '70px' }}
                      value={formData.amavasya.note}
                      onChange={(e) => update('amavasya', { ...formData.amavasya, note: e.target.value })}
                    />
                  </label>
                </div>
              </>
            )}

            {activeTab === 'contact' && (
              <div className="pane card">
                <div className="row2">
                  <label>
                    Contact email
                    <input type="email" value={formData.email} onChange={(e) => update('email', e.target.value)} />
                  </label>
                  <label>
                    Phone / WhatsApp number (shown as text)
                    <input value={formData.phone} onChange={(e) => update('phone', e.target.value)} />
                  </label>
                </div>
                <label>
                  Address line
                  <input value={formData.address} onChange={(e) => update('address', e.target.value)} />
                </label>
                <label>
                  Exact Google Maps link of the temple (paste the Share link)
                  <input
                    value={formData.mapUrl === DEFAULT_CONFIG.mapUrl ? '' : formData.mapUrl}
                    placeholder="https://maps.app.goo.gl/..."
                    onChange={(e) => update('mapUrl', safeUrl(e.target.value) || DEFAULT_CONFIG.mapUrl)}
                  />
                </label>
                <div className="row2">
                  <label>
                    Facebook link
                    <input value={formData.social.facebook} onChange={(e) => update('social', { ...formData.social, facebook: e.target.value })} />
                  </label>
                  <label>
                    YouTube link
                    <input value={formData.social.youtube} onChange={(e) => update('social', { ...formData.social, youtube: e.target.value })} />
                  </label>
                  <label>
                    Instagram link
                    <input value={formData.social.instagram} onChange={(e) => update('social', { ...formData.social, instagram: e.target.value })} />
                  </label>
                  <label>
                    WhatsApp link
                    <input value={formData.social.whatsapp} onChange={(e) => update('social', { ...formData.social, whatsapp: e.target.value })} />
                  </label>
                  <label>
                    Telegram link
                    <input value={formData.social.telegram} onChange={(e) => update('social', { ...formData.social, telegram: e.target.value })} />
                  </label>
                  <label>
                    X (Twitter) link
                    <input value={formData.social.x} onChange={(e) => update('social', { ...formData.social, x: e.target.value })} />
                  </label>
                </div>
              </div>
            )}

            {activeTab === 'photos' && (
              <div className="pane card">
                <h3>Temple logo</h3>
                <div className="photo-row">
                  <img src={logoPreview || logo} alt="Current logo" />
                  <span className="hint">Shown in the header, hero and tab. Square images work best.</span>
                  <span style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <label className="btn small" style={{ cursor: 'pointer' }}>
                      Replace
                      <input
                        type="file"
                        accept="image/*"
                        hidden
                        onChange={(e) => e.target.files?.[0] && handleLogoChange(e.target.files[0])}
                      />
                    </label>
                    <button className="btn small" type="button" onClick={handleLogoReset}>Reset</button>
                  </span>
                </div>
                <h3 style={{ marginTop: '0.8rem' }}>Gallery photos</h3>
                <div className="row2">
                  <label>
                    Caption for new photos
                    <input maxLength={100} placeholder="Optional" id="phCap" />
                  </label>
                  <label>
                    Add photos
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={(e) => {
                        const cap = (document.getElementById('phCap') as HTMLInputElement)?.value || '';
                        if (e.target.files) handlePhotoUpload(e.target.files, cap);
                      }}
                    />
                  </label>
                </div>
                <p className="hint" role="status">{photoStatus}</p>
                <div className="pane">
                  {gallery.length === 0 ? (
                    <p className="hint">No gallery photos yet.</p>
                  ) : (
                    gallery.map((it) => (
                      <div key={it.id} className="photo-row">
                        <img src={it.data} alt="" />
                        <input
                          defaultValue={it.title}
                          maxLength={100}
                          aria-label="Caption"
                          onBlur={(e) => handleUpdateCaption(it.id, e.target.value.trim())}
                        />
                        <button className="btn small" type="button" onClick={() => handleDeletePhoto(it.id)}>
                          Delete
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {activeTab === 'videos' && (
              <div className="pane card">
                <div className="pane">
                  {videoList.length === 0 && <p className="hint">No videos yet.</p>}
                  {videoList.map((v, i) => (
                    <div key={i} className="vrow">
                      <input
                        placeholder="Video title"
                        value={v.title}
                        aria-label="Video title"
                        onChange={(e) => setVideoList((prev) => prev.map((x, j) => j === i ? { ...x, title: e.target.value } : x))}
                      />
                      <input
                        placeholder="https://youtube.com/watch?v=..."
                        value={v.url}
                        aria-label="Video link"
                        onChange={(e) => setVideoList((prev) => prev.map((x, j) => j === i ? { ...x, url: e.target.value } : x))}
                      />
                      <button className="btn small" type="button" onClick={() => setVideoList((prev) => prev.filter((_, j) => j !== i))}>
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
                <button className="btn small" type="button" onClick={() => setVideoList((prev) => [...prev, { title: '', url: '' }])}>
                  Add video
                </button>
              </div>
            )}

            {activeTab === 'near' && (
              <div className="pane card">
                <div className="pane">
                  {nearList.length === 0 && <p className="hint">No places yet.</p>}
                  {nearList.map((v, i) => (
                    <div key={i} className="vrow">
                      <input
                        placeholder="Place name"
                        value={v.t}
                        aria-label="Place name"
                        onChange={(e) => setNearList((prev) => prev.map((x, j) => j === i ? { ...x, t: e.target.value } : x))}
                      />
                      <input
                        placeholder="Short description"
                        value={v.p}
                        aria-label="Description"
                        onChange={(e) => setNearList((prev) => prev.map((x, j) => j === i ? { ...x, p: e.target.value } : x))}
                      />
                      <button className="btn small" type="button" onClick={() => setNearList((prev) => prev.filter((_, j) => j !== i))}>
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
                <button className="btn small" type="button" onClick={() => setNearList((prev) => [...prev, { t: '', p: '' }])}>
                  Add place
                </button>
              </div>
            )}

            {activeTab === 'about' && (
              <div className="pane card">
                <label>
                  About text (blank line starts a new paragraph)
                  <textarea
                    style={{ minHeight: '220px' }}
                    value={formData.about}
                    onChange={(e) => update('about', e.target.value)}
                  />
                </label>
              </div>
            )}

            {activeTab === 'inbox' && (
              <div className="pane">
                {inbox.length === 0 ? (
                  <div className="note">No feedback yet.</div>
                ) : (
                  inbox.map((fb) => (
                    <div key={fb.id} className="fb">
                      <header>
                        <span>{fb.name || 'Anonymous'}{fb.rating ? '  ' + '★'.repeat(fb.rating) : ''}</span>
                        <span>{new Date(fb.created_at).toLocaleString('en-IN')}</span>
                      </header>
                      <p>{fb.message}</p>
                      {fb.contact && <small className="hint">Contact: {fb.contact}</small>}
                      <div className="acts">
                        {fb.contact && fb.contact.includes('@') && (
                          <a className="btn small" href={`mailto:${fb.contact.trim()}`}>Reply by email</a>
                        )}
                        <button className="btn small" type="button" onClick={() => handleDeleteFeedback(fb.id)}>
                          Delete
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {activeTab !== 'inbox' && (
              <div style={{ display: 'flex', gap: '0.7rem', flexWrap: 'wrap' }}>
                <button className="btn solid" type="button" onClick={handleSave}>Save changes</button>
                <button className="btn" type="button" onClick={handleSignOut}>Log out</button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function LoginBox({
  onSignIn,
  onSignUp,
  err,
}: {
  onSignIn: (email: string, password: string) => void;
  onSignUp: (email: string, password: string) => void;
  err: string;
}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSignIn(email, password);
      }}
      style={{ display: 'grid', gap: '0.9rem' }}
    >
      <label>
        Admin email
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="you@example.com" />
      </label>
      <label>
        Password
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required placeholder="Password" />
      </label>
      <div style={{ display: 'flex', gap: '0.7rem', flexWrap: 'wrap' }}>
        <button className="btn solid" type="submit">Sign in</button>
        <button className="btn" type="button" onClick={() => onSignUp(email, password)}>
          Create account
        </button>
      </div>
      <p className="err">{err}</p>
    </form>
  );
}
