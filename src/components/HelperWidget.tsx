import { useEffect, useMemo, useRef, useState } from 'react';
import { Bot, ChevronDown, MessageCircle, Send, X, Phone, Mail } from 'lucide-react';
import { invokeEdgeFunction, supabase } from '@/lib/supabase';
import { useSiteData } from '@/hooks/useSiteData';

type Faq = { question: string; answer: string };
type Message = { from: 'helper' | 'visitor'; text: string; fallback?: boolean };
type ChatSettings = {
  enabled: boolean;
  bot_name: string;
  welcome_message: string;
  accent_color: string;
  contact_email: string;
  contact_phone: string;
  logo: string | null;
  logo_shape: 'circle' | 'rounded' | 'square';
  logo_size: number;
};

const QUICK_SUGGESTIONS = [
  'Temple hours',
  'How to reach the temple',
  'Kali Puja 2026 date',
  'Contact the committee',
  'মন্দির কোথায় অবস্থিত?',
];

function sessionId(): string {
  let id = sessionStorage.getItem('bkchat_session');
  if (!id) {
    id = `s-${Math.random().toString(36).slice(2)}-${Date.now()}`;
    sessionStorage.setItem('bkchat_session', id);
  }
  return id;
}

export function HelperWidget() {
  const { config } = useSiteData();
  const [settings, setSettings] = useState<ChatSettings | null>(null);
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [typing, setTyping] = useState(false);
  const [sendError, setSendError] = useState('');
  const [suggestionsOpen, setSuggestionsOpen] = useState(true);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inFlightRef = useRef(false);
  const lastSubmitAtRef = useRef(0);

  useEffect(() => {
    const load = async () => {
      const [{ data: s }, faqResult] = await Promise.all([
        supabase
          .from('chatbot_settings')
          .select('enabled, bot_name, welcome_message, accent_color, contact_email, contact_phone, logo, logo_shape, logo_size')
          .eq('id', 1)
          .maybeSingle(),
        supabase
          .from('faq_entries')
          .select('question, answer')
          .eq('active', true)
          .order('created_at'),
      ]);
      if (s) setSettings(s as unknown as ChatSettings);
      if (faqResult.data?.length) setFaqs(faqResult.data as Faq[]);
    };
    void load();

    // Live updates: settings (including logo) apply without a reload.
    const channel = supabase
      .channel('chatbot-settings-live')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'chatbot_settings' },
        () => void load(),
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setFaqs = (rows: Faq[]) => setFaqsState(rows);
  const [faqs, setFaqsState] = useState<Faq[]>([]);

  const welcome = useMemo<Message>(() => ({
    from: 'helper',
    text: settings?.welcome_message?.trim()
      ? settings.welcome_message
      : 'Namaste! I am HELPER — I can answer your questions about Shri Shri Buri Kali Mata temple: hours, location, puja dates, contact, gallery, and more. How can I assist you?',
  }), [settings?.welcome_message]);

  useEffect(() => {
    if (open) bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, typing, open]);

  useEffect(() => {
    if (!open) return;
    const onBack = (e: Event) => {
      e.preventDefault();
      setOpen(false);
    };
    window.addEventListener('bkm:android-back', onBack);
    return () => window.removeEventListener('bkm:android-back', onBack);
  }, [open]);

  const accent = settings?.accent_color || '#ea580c';
  const logoSize = settings?.logo_size || 40;
  const logoShape = settings?.logo_shape || 'circle';
  const shapeClass = logoShape === 'circle' ? 'rounded-full' : logoShape === 'square' ? 'rounded-none' : 'rounded-xl';

  const botAvatar = settings?.logo
    ? <img src={settings.logo} alt="" className={`h-full w-full object-cover ${shapeClass}`} style={{ height: logoSize, width: logoSize }} />
    : <MessageCircle size={17} />;

  const ask = async (text: string) => {
    const trimmed = text.trim();
    const now = Date.now();
    if (!trimmed || typing || inFlightRef.current || now - lastSubmitAtRef.current < 400) return;

    inFlightRef.current = true;
    lastSubmitAtRef.current = now;
    setMessages((prev) => [...prev, { from: 'visitor', text: trimmed }]);
    setInput('');
    setSuggestionsOpen(false);
    setTyping(true);
    setSendError('');

    const history = messages.slice(-20).map((m) => ({
      role: m.from === 'helper' ? 'model' : 'visitor',
      content: m.text,
    }));

    try {
      const resp = await invokeEdgeFunction<{ reply?: string; fallback?: boolean; error?: string }>(
        'chat-ai',
        {
          action: 'ask',
          question: trimmed,
          history,
          sessionId: sessionId(),
        }
      );
      const body = resp.data;
      if (!resp.ok || !body?.reply) {
        throw new Error(body?.error || 'এই মুহূর্তে সহায়ক উত্তর দিতে পারছে না। একটু পরে আবার চেষ্টা করুন।');
      }
      setMessages((prev) => [...prev, { from: 'helper', text: String(body.reply), fallback: !!body.fallback }]);
    } catch (err) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'এই মুহূর্তে সহায়ক উত্তর দিতে পারছে না। অনুগ্রহ করে কিছুক্ষণ পরে চেষ্টা করুন।';
      setSendError(message);
    } finally {
      inFlightRef.current = false;
      setTyping(false);
    }
  };

  if (settings && !settings.enabled) return null;

  return (
    <>
      <button
        aria-label="Open support chat"
        onClick={() => setOpen((o) => !o)}
        className="fixed bottom-5 right-5 z-50 flex h-14 w-14 items-center justify-center rounded-full text-white shadow-xl transition hover:scale-105 active:scale-95"
        style={{ backgroundColor: accent }}
      >
        {open ? <X size={22} /> : settings?.logo
          ? <img src={settings.logo} alt="" className={`object-cover ${shapeClass}`} style={{ height: logoSize, width: logoSize }} />
          : <Bot size={25} />}
        {!open && (
          <span className="absolute -right-0.5 -top-0.5 h-3.5 w-3.5 rounded-full border-2 border-white bg-emerald-400" />
        )}
      </button>

      {open && (
        <section className="fixed bottom-24 right-5 z-50 flex w-[min(380px,calc(100vw-24px))] flex-col overflow-hidden rounded-3xl border border-orange-100 bg-white shadow-2xl shadow-orange-900/15">
          <header className="flex items-center justify-between px-4 py-3 text-white" style={{ backgroundColor: accent }}>
            <div className="flex items-center gap-3">
              <div className="flex items-center justify-center bg-white/20 p-1.5" style={{ height: logoSize + 8, width: logoSize + 8, borderRadius: logoShape === 'circle' ? '9999px' : logoShape === 'square' ? '0' : '0.75rem' }}>
                {botAvatar}
              </div>
              <div>
                <b className="block text-sm">{settings?.bot_name || 'HELPER OF BURUKALIMATA'}</b>
                <span className="text-xs text-white/80">মন্দির ও সাধারণ জ্ঞান AI সহায়ক · ২৪/৭ সক্রিয়</span>
              </div>
            </div>
            <button onClick={() => setOpen(false)} aria-label="Close chat" className="rounded-lg p-1 hover:bg-white/10">
              <X size={17} />
            </button>
          </header>

          <div className="flex max-h-80 flex-col gap-2.5 overflow-y-auto px-4 py-3">
            {[welcome, ...messages].map((msg, i) => (
              <div
                key={i}
                className={`max-w-[88%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                  msg.from === 'helper' ? 'self-start bg-orange-50 text-stone-700' : 'self-end bg-stone-900 text-white'
                }`}
              >
                {msg.text.split(/(\*\*[^*]+\*\*)/g).map((part, idx) =>
                  part.startsWith('**') && part.endsWith('**') && part.length > 4 ? (
                    <strong key={idx} className="font-semibold">
                      {part.slice(2, -2)}
                    </strong>
                  ) : (
                    <span key={idx}>{part.replace(/^\s*[*#]+\s+/gm, '• ')}</span>
                  )
                )}
                {msg.from === 'helper' && msg.fallback && (settings?.contact_email || settings?.contact_phone || config.email || config.phone) && (
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {(settings?.contact_email || config.email) && (
                      <a
                        href={`mailto:${settings?.contact_email || config.email}`}
                        className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold text-white"
                        style={{ backgroundColor: accent }}
                      >
                        <Mail size={13} /> Contact administration
                      </a>
                    )}
                    {(settings?.contact_phone || config.phone) && (
                      <a
                        href={`tel:${(settings?.contact_phone || config.phone).replace(/\s+/g, '')}`}
                        className="inline-flex items-center gap-1.5 rounded-full bg-stone-200 px-3 py-1.5 text-xs font-bold text-stone-700"
                      >
                        <Phone size={13} /> Call
                      </a>
                    )}
                  </div>
                )}
              </div>
            ))}
            {typing && (
              <div className="flex gap-1 self-start px-3 py-2">
                <span className="h-2 w-2 animate-bounce rounded-full bg-orange-400 [animation-delay:0ms]" />
                <span className="h-2 w-2 animate-bounce rounded-full bg-orange-400 [animation-delay:150ms]" />
                <span className="h-2 w-2 animate-bounce rounded-full bg-orange-400 [animation-delay:300ms]" />
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          {sendError && (
            <p className="mx-4 mb-2 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">{sendError}</p>
          )}

          <div className="border-t border-stone-100">
            <button
              onClick={() => setSuggestionsOpen((o) => !o)}
              className="flex w-full items-center justify-between px-4 py-2 text-xs font-semibold text-stone-400 hover:text-stone-600"
            >
              <span>Quick questions</span>
              <ChevronDown size={14} className={`transition-transform ${suggestionsOpen ? 'rotate-180' : ''}`} />
            </button>
            {suggestionsOpen && (
              <div className="flex flex-wrap gap-1.5 px-4 pb-3">
                {QUICK_SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    onClick={() => void ask(s)}
                    className="rounded-full border border-orange-200 bg-orange-50 px-3 py-1.5 text-xs font-semibold text-orange-700 hover:bg-orange-100"
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void ask(input);
            }}
            className="flex items-center gap-2 border-t border-stone-100 p-3"
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="যে কোনো প্রশ্ন করুন (বাংলা / English)…"
              className="min-w-0 flex-1 rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm text-stone-900 placeholder:text-stone-400 outline-none focus:border-orange-500"
            />
            <button
              type="submit"
              disabled={typing}
              className="rounded-xl p-2.5 text-white disabled:opacity-60"
              style={{ backgroundColor: accent }}
              aria-label="Send"
            >
              <Send size={16} />
            </button>
          </form>
        </section>
      )}
    </>
  );
}
