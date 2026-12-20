import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bot, ChevronDown, MessageCircle, Send, X, Phone, Mail, Sparkles, Wifi, WifiOff } from 'lucide-react';
import { invokeEdgeFunction, isNativeAppWithoutBackend, supabase } from '@/lib/supabase';
import { useSiteData } from '@/hooks/useSiteData';
import { resolveTempleLogo } from '@/lib/constants';
import { matchVerifiedTempleKnowledge } from '../../server/chatPrompt';

type Faq = { question: string; answer: string };
type MessageProvider = 'google_ai_studio' | 'fast_local' | 'offline_fallback';
type Message = {
  from: 'helper' | 'visitor';
  text: string;
  fallback?: boolean;
  provider?: MessageProvider;
  model?: string | null;
  latencyMs?: number;
};

type AiStatus = {
  connected: boolean;
  sourceLabelBn?: string;
  primaryModel?: string;
  lastLatencyMs?: number | null;
};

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
  const { config, logo: unifiedLogo } = useSiteData();
  const [settings, setSettings] = useState<ChatSettings | null>(null);
  const [aiStatus, setAiStatus] = useState<AiStatus | null>(null);
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [typing, setTyping] = useState(false);
  const [waitSec, setWaitSec] = useState(0);
  const [sendError, setSendError] = useState('');
  const [suggestionsOpen, setSuggestionsOpen] = useState(true);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inFlightRef = useRef(false);
  const lastSubmitAtRef = useRef(0);

  const refreshAiStatus = useCallback(async () => {
    if (isNativeAppWithoutBackend()) {
      setAiStatus({
        connected: false,
        sourceLabelBn: 'অফলাইন মন্দির তথ্য মোড',
      });
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 6_000);
    try {
      const resp = await invokeEdgeFunction<AiStatus>(
        'chat-ai',
        { action: 'status' },
        undefined,
        { signal: controller.signal }
      );
      if (resp.ok && resp.data && typeof resp.data.connected === 'boolean') {
        setAiStatus(resp.data);
      } else {
        setAiStatus({
          connected: false,
          sourceLabelBn: 'অফলাইন মন্দির তথ্য মোড',
        });
      }
    } catch {
      setAiStatus({
        connected: false,
        sourceLabelBn: 'অফলাইন মন্দির তথ্য মোড',
      });
    } finally {
      window.clearTimeout(timer);
    }
  }, []);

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
    void refreshAiStatus();

    const channel = supabase
      .channel('chatbot-settings-live')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'chatbot_settings' },
        () => {
          void load();
          void refreshAiStatus();
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshAiStatus]);

  useEffect(() => {
    if (open) {
      void refreshAiStatus();
    }
  }, [open, refreshAiStatus]);

  useEffect(() => {
    if (!typing) {
      setWaitSec(0);
      return;
    }
    const timer = window.setInterval(() => {
      setWaitSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [typing]);

  const setFaqs = (rows: Faq[]) => setFaqsState(rows);
  const [faqs, setFaqsState] = useState<Faq[]>([]);

  const welcome = useMemo<Message>(() => ({
    from: 'helper',
    text: settings?.welcome_message?.trim()
      ? settings.welcome_message
      : 'নমস্কার! 😊 জিয়াগঞ্জ শ্রীশ্রী বুড়ি কালী মাতা ওয়েবসাইটের AI সহায়ক-এ আপনাকে স্বাগতম। মন্দিরের সময়সূচি, পূজার তারিখ বা সাধারণ যেকোনো প্রশ্ন বাংলা বা ইংরেজিতে জিজ্ঞাসা করুন!',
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
  const effectiveLogo = resolveTempleLogo(unifiedLogo || settings?.logo);

  const botAvatar = effectiveLogo
    ? <img src={effectiveLogo} alt="" className={`h-full w-full object-cover ${shapeClass}`} style={{ height: logoSize, width: logoSize }} />
    : <MessageCircle size={17} />;

  const buildLocalOfflineReply = useCallback(
    (question: string): { reply: string; fallback: boolean; provider: MessageProvider } => {
      const matched = matchVerifiedTempleKnowledge({
        question,
        config,
        faqs,
        contactEmail: settings?.contact_email || config.email,
        contactPhone: settings?.contact_phone || config.phone,
        botName: settings?.bot_name || 'HELPER OF BURUKALIMATA',
      });
      if (matched) {
        return { reply: matched, fallback: false, provider: 'offline_fallback' };
      }
      const noBackend = isNativeAppWithoutBackend();
      return {
        reply: noBackend
          ? 'এই মুহূর্তে অ্যাপটি অফলাইন মন্দির তথ্য মোডে চলছে (লাইভ সার্ভার URL যুক্ত না থাকায়)। মন্দিরের সময়সূচি, ঠিকানা, কালী পূজার তারিখ, পুরোহিত বা যোগাযোগ সম্পর্কে জানতে নিচের Quick questions ব্যবহার করুন অথবা সরাসরি মন্দির কমিটির সঙ্গে যোগাযোগ করুন।'
          : 'এই মুহূর্তে লাইভ AI সার্ভারের সাথে সংযোগ পাওয়া যাচ্ছে না। মন্দিরের সময়সূচি, ঠিকানা, পূজার তারিখ বা যোগাযোগ সম্পর্কে জিজ্ঞাসা করুন অথবা নিচে থেকে যোগাযোগ করুন।',
        fallback: true,
        provider: 'offline_fallback',
      };
    },
    [config, faqs, settings?.bot_name, settings?.contact_email, settings?.contact_phone]
  );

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

    if (isNativeAppWithoutBackend()) {
      const localRes = buildLocalOfflineReply(trimmed);
      setAiStatus({ connected: false, sourceLabelBn: 'অফলাইন মন্দির তথ্য মোড' });
      setMessages((prev) => [
        ...prev,
        {
          from: 'helper',
          text: localRes.reply,
          fallback: localRes.fallback,
          provider: localRes.provider,
        },
      ]);
      inFlightRef.current = false;
      setTyping(false);
      return;
    }

    const history = messages.slice(-20).map((m) => ({
      role: m.from === 'helper' ? 'model' : 'visitor',
      content: m.text,
    }));

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 55_000);

    try {
      const resp = await invokeEdgeFunction<{
        reply?: string;
        fallback?: boolean;
        error?: string;
        aiConnected?: boolean;
        provider?: MessageProvider;
        model?: string | null;
        latencyMs?: number;
      }>(
        'chat-ai',
        {
          action: 'ask',
          question: trimmed,
          history,
          sessionId: sessionId(),
        },
        undefined,
        { signal: controller.signal }
      );
      const body = resp.data;
      if (typeof body?.aiConnected === 'boolean') {
        setAiStatus((prev) => ({
          ...(prev || {}),
          connected: body.aiConnected!,
          lastLatencyMs: body.latencyMs ?? prev?.lastLatencyMs ?? null,
        }));
      }
      if (!resp.ok || !body?.reply) {
        const localRes = buildLocalOfflineReply(trimmed);
        setAiStatus((prev) => (prev ? prev : { connected: false, sourceLabelBn: 'অফলাইন মন্দির তথ্য মোড' }));
        setMessages((prev) => [
          ...prev,
          {
            from: 'helper',
            text: body?.error && localRes.fallback ? body.error : localRes.reply,
            fallback: body?.error && localRes.fallback ? true : localRes.fallback,
            provider: localRes.provider,
          },
        ]);
        return;
      }
      setMessages((prev) => [
        ...prev,
        {
          from: 'helper',
          text: String(body.reply),
          fallback: !!body.fallback,
          provider: body.provider,
          model: body.model ?? null,
          latencyMs: body.latencyMs,
        },
      ]);
    } catch {
      const localRes = buildLocalOfflineReply(trimmed);
      setAiStatus({ connected: false, sourceLabelBn: 'অফলাইন মন্দির তথ্য মোড' });
      setMessages((prev) => [
        ...prev,
        {
          from: 'helper',
          text: localRes.reply,
          fallback: localRes.fallback,
          provider: localRes.provider,
        },
      ]);
    } finally {
      window.clearTimeout(timeoutId);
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
        className="fixed bottom-[calc(1rem+env(safe-area-inset-bottom,0px))] right-4 sm:right-5 z-50 flex h-14 w-14 items-center justify-center rounded-full text-white shadow-xl transition hover:scale-105 active:scale-95"
        style={{ backgroundColor: accent }}
      >
        {open ? <X size={22} /> : effectiveLogo
          ? <img src={effectiveLogo} alt="" className={`object-cover ${shapeClass}`} style={{ height: logoSize, width: logoSize }} />
          : <Bot size={25} />}
        {!open && (
          <span
            className={`absolute -right-0.5 -top-0.5 h-3.5 w-3.5 rounded-full border-2 border-white ${
              aiStatus?.connected === false ? 'bg-amber-400' : 'bg-emerald-400'
            }`}
          />
        )}
      </button>

      {open && (
        <section className="fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom,0px))] right-3 sm:right-5 z-50 flex max-h-[calc(100dvh-6.75rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] w-[min(380px,calc(100vw-24px))] flex-col overflow-hidden rounded-3xl border border-orange-100 bg-white shadow-2xl shadow-orange-900/15">
          <header className="flex shrink-0 items-center justify-between px-4 py-3 text-white" style={{ backgroundColor: accent }}>
            <div className="flex items-center gap-3">
              <div className="flex items-center justify-center bg-white/20 p-1.5" style={{ height: logoSize + 8, width: logoSize + 8, borderRadius: logoShape === 'circle' ? '9999px' : logoShape === 'square' ? '0' : '0.75rem' }}>
                {botAvatar}
              </div>
              <div>
                <b className="block text-sm">{settings?.bot_name || 'HELPER OF BURUKALIMATA'}</b>
                <span className="text-xs text-white/85">মন্দির ও সাধারণ জ্ঞান AI সহায়ক · ২৪/৭ সক্রিয়</span>
              </div>
            </div>
            <button onClick={() => setOpen(false)} aria-label="Close chat" className="rounded-lg p-1 hover:bg-white/10">
              <X size={17} />
            </button>
          </header>

          <div
            data-testid="chat-ai-connection-banner"
            className={`flex shrink-0 items-center justify-between gap-2 border-b px-4 py-1.5 text-[11px] font-semibold ${
              aiStatus?.connected
                ? 'border-emerald-100 bg-emerald-50 text-emerald-800'
                : 'border-amber-100 bg-amber-50 text-amber-800'
            }`}
          >
            <span className="flex items-center gap-1.5">
              {aiStatus?.connected ? (
                <>
                  <Wifi size={12} className="text-emerald-600" />
                  <span>Google AI Studio API সংযুক্ত</span>
                </>
              ) : (
                <>
                  <WifiOff size={12} className="text-amber-600" />
                  <span>{aiStatus ? (aiStatus.sourceLabelBn || 'অফলাইন মন্দির তথ্য মোড') : 'সংযোগ যাচাই হচ্ছে…'}</span>
                </>
              )}
            </span>
            {aiStatus?.connected && (
              <span className="text-[10px] text-emerald-700/80">
                {aiStatus.lastLatencyMs ? `শেষ উত্তর: ${(aiStatus.lastLatencyMs / 1000).toFixed(1)}s` : aiStatus.primaryModel || 'Gemini দ্রুত মোড'}
              </span>
            )}
          </div>

          <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto px-4 py-3">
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
                {msg.from === 'helper' && msg.provider === 'google_ai_studio' && (
                  <div className="mt-1.5 flex items-center gap-1 text-[10px] font-semibold text-emerald-700">
                    <Sparkles size={10} />
                    <span>
                      Google AI Studio{msg.latencyMs ? ` · ${(msg.latencyMs / 1000).toFixed(1)}s` : ''}
                    </span>
                  </div>
                )}
                {msg.from === 'helper' && msg.provider === 'fast_local' && (
                  <div className="mt-1 text-[10px] font-medium text-stone-400">
                    তাৎক্ষণিক উত্তর
                  </div>
                )}
                {msg.from === 'helper' && msg.provider === 'offline_fallback' && !msg.fallback && (
                  <div className="mt-1 text-[10px] font-medium text-amber-700">
                    যাচাইকৃত অফলাইন মন্দির তথ্য
                  </div>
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
              <div className="flex items-center gap-2 self-start rounded-2xl bg-orange-50 px-3 py-2 text-xs text-stone-500">
                <div className="flex gap-1">
                  <span className="h-2 w-2 animate-bounce rounded-full bg-orange-400 [animation-delay:0ms]" />
                  <span className="h-2 w-2 animate-bounce rounded-full bg-orange-400 [animation-delay:150ms]" />
                  <span className="h-2 w-2 animate-bounce rounded-full bg-orange-400 [animation-delay:300ms]" />
                </div>
                <span>উত্তর তৈরি হচ্ছে{waitSec > 0 ? ` (${waitSec} সে.)` : '…'}</span>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          {sendError && (
            <p className="mx-4 mb-2 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">{sendError}</p>
          )}

          <div className="shrink-0 border-t border-stone-100">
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
