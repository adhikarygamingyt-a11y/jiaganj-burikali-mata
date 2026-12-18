import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { formatTime, getTempleStatus } from './hoursUtils';
import {
  mergeConfig,
  DEFAULT_CONFIG,
  DEFAULT_TEMPLE_LOGO,
  resolveTempleLogo,
  safeUrl,
  safeAudioUrl,
  parseVideoUrl,
} from './constants';
import { maskEmail } from './userUtils';
import { getIstClockSnapshot, getGreetingForIstHour, toBnDigits } from './istClock';
import {
  computePanjikaDay,
  getMonthDays,
  getYearSummary,
  getUpcomingEvents,
  toBengaliDigits,
} from '../../server/panjika';
import {
  classifyChatIntent,
  normalizeChatHistory,
  buildChatbotSystemInstruction,
  matchVerifiedTempleKnowledge,
  mapAiErrorMessage,
} from '../../server/chatPrompt';
import {
  FAST_CHAT_MODEL,
  buildCandidateApiKeys,
  buildInteractionInputFromHistory,
  checkAndRecordThrottle,
  dedupeInFlight,
  resetRateLimitState,
  withGeminiRetry,
} from '../../server/geminiClient';
import {
  isProtectedFieldPath,
  applyProposalChange,
  rollbackHistoryChange,
  type AiBrainProposal,
} from '../../server/aiBrain';
import type { DbState } from '../../server/db';

describe('hoursUtils', () => {
  it('formats 24h time strings cleanly and handles null', () => {
    assert.equal(formatTime(null), 'Closed');
    assert.match(formatTime('05:00'), /5:00/i);
    assert.match(formatTime('21:00'), /9:00/i);
  });

  it('determines open/closed status using IST timezone and special overrides', () => {
    const regular = [
      { day_of_week: 0, open_time: '05:00', close_time: '21:00', is_closed: false },
      { day_of_week: 1, open_time: '05:00', close_time: '21:00', is_closed: false },
      { day_of_week: 2, open_time: '05:00', close_time: '21:00', is_closed: false },
      { day_of_week: 3, open_time: '05:00', close_time: '21:00', is_closed: false },
      { day_of_week: 4, open_time: '05:00', close_time: '21:00', is_closed: false },
      { day_of_week: 5, open_time: '05:00', close_time: '21:00', is_closed: false },
      { day_of_week: 6, open_time: '05:00', close_time: '21:00', is_closed: false },
    ];
    const middayIst = new Date('2026-10-10T10:00:00Z');
    assert.equal(getTempleStatus([], regular, middayIst).isOpen, true);

    const lateIst = new Date('2026-10-10T17:00:00Z');
    assert.equal(getTempleStatus([], regular, lateIst).isOpen, false);

    const special = [
      {
        date: '2026-10-10',
        label: 'Amavasya Puja',
        open_time: '05:00',
        close_time: '23:59',
        is_closed: false,
        special_notice: 'Night Aarti',
      },
    ];
    const specialStatus = getTempleStatus(special, regular, lateIst);
    assert.equal(specialStatus.isOpen, true);
    assert.equal(specialStatus.label, 'Amavasya Puja');
    assert.equal(specialStatus.notice, 'Night Aarti');
  });
});

describe('constants & config merging + BGM URLs', () => {
  it('merges partial overrides & bgm without mutating DEFAULT_CONFIG', () => {
    const merged = mergeConfig(DEFAULT_CONFIG, {
      notice: 'Updated Notice',
      templeHours: { open: '4:30 AM', close: '9:30 PM', note: 'Special' },
      bgm: {
        enabled: true,
        playbackState: 'playing',
        muted: false,
        loop: true,
        autoPlay: true,
        volume: 0.55,
        activeTrackId: 'preset-kali',
        title: 'Kali Meditation',
        url: '/audio/kali-meditation-bgm.mp3',
        tracks: DEFAULT_CONFIG.bgm!.tracks,
      },
    });
    assert.equal(merged.notice, 'Updated Notice');
    assert.equal(merged.templeHours.open, '4:30 AM');
    assert.equal(merged.bgm?.volume, 0.55);
    assert.equal(merged.bgm?.activeTrackId, 'preset-kali');
    assert.equal(merged.email, DEFAULT_CONFIG.email);
    assert.notEqual(DEFAULT_CONFIG.notice, 'Updated Notice');
  });

  it('validates safe URLs and safeAudioUrl cleanly', () => {
    assert.equal(safeUrl('https://youtube.com/watch?v=9zhZf85YQZs'), 'https://youtube.com/watch?v=9zhZf85YQZs');
    assert.equal(safeUrl('javascript:alert(1)'), '');
    assert.equal(safeUrl('not-a-url'), '');
    assert.equal(safeAudioUrl('/audio/temple-bgm.mp3'), '/audio/temple-bgm.mp3');
    assert.equal(safeAudioUrl('https://cdn.example.com/bgm.mp3'), 'https://cdn.example.com/bgm.mp3');
    assert.equal(safeAudioUrl('javascript:alert(1)'), '');
  });

  it('parses YouTube watch and short URLs into embed + thumbnail metadata', () => {
    const yt = parseVideoUrl('https://www.youtube.com/watch?v=9zhZf85YQZs');
    assert.ok(yt);
    assert.equal(yt.host, 'YouTube');
    assert.equal(yt.isEmbeddable, true);
    assert.equal(yt.embedUrl, 'https://www.youtube.com/embed/9zhZf85YQZs');

    const shortYt = parseVideoUrl('https://youtu.be/zpRztDo_2KM');
    assert.ok(shortYt);
    assert.equal(shortYt.embedUrl, 'https://www.youtube.com/embed/zpRztDo_2KM');
  });

  it('uses unified DEFAULT_TEMPLE_LOGO fallback and বুড়িকালিকা মাতা branding', () => {
    assert.equal(resolveTempleLogo(null), DEFAULT_TEMPLE_LOGO);
    assert.equal(resolveTempleLogo('   '), DEFAULT_TEMPLE_LOGO);
    assert.equal(resolveTempleLogo('data:image/png;base64,abc'), 'data:image/png;base64,abc');
    assert.ok(DEFAULT_CONFIG.lead.includes('বুড়িকালিকা মাতা'));
    assert.equal(DEFAULT_CONFIG.lead.includes('মা কালী'), false);
    const kaliTrack = DEFAULT_CONFIG.bgm?.tracks.find((t) => t.id === 'preset-kali');
    assert.ok(kaliTrack?.title.includes('বুড়িকালিকা মাতা'));
  });
});

describe('userUtils', () => {
  it('masks admin emails cleanly', () => {
    assert.equal(maskEmail('templeofficial99@gmail.com'), 't**************9@gmail.com');
    assert.equal(maskEmail('ab@temple.org'), 'a*@temple.org');
  });
});

describe('istClock (Asia/Kolkata UTC+05:30 live time & greetings)', () => {
  it('computes accurate IST wall-clock time regardless of UTC timestamp', () => {
    // 2026-12-11T04:05:09Z => 09:35:09 AM IST (Morning)
    const morning = getIstClockSnapshot(new Date('2026-12-11T04:05:09Z'));
    assert.equal(morning.ymd, '2026-12-11');
    assert.equal(morning.hour24, 9);
    assert.equal(morning.time12En, '09:35:09 AM');
    assert.equal(morning.greetingBn, 'সুপ্রভাত!');
    assert.equal(morning.hasTimezoneError, false);

    // 2026-12-11T09:00:00Z => 14:30:00 PM IST (Afternoon)
    const afternoon = getIstClockSnapshot(new Date('2026-12-11T09:00:00Z'));
    assert.equal(afternoon.time12En, '02:30:00 PM');
    assert.equal(afternoon.greetingBn, 'শুভ অপরাহ্ণ!');

    // 2026-12-11T13:30:00Z => 19:00:00 PM IST (Evening)
    const evening = getIstClockSnapshot(new Date('2026-12-11T13:30:00Z'));
    assert.equal(evening.greetingBn, 'শুভ সন্ধ্যা!');

    // 2026-12-11T17:30:00Z => 23:00:00 PM IST (Night)
    const night = getIstClockSnapshot(new Date('2026-12-11T17:30:00Z'));
    assert.equal(night.greetingBn, 'শুভ রাত্রি!');
  });

  it('recovers gracefully from an invalid Date object and converts Bengali numerals', () => {
    const recovered = getIstClockSnapshot(new Date('invalid-date'));
    assert.equal(recovered.hasTimezoneError, true);
    assert.ok(recovered.ymd.match(/^\d{4}-\d{2}-\d{2}$/));
    assert.equal(toBnDigits('2026-12-11'), '২০২৬-১২-১১');
    assert.equal(getGreetingForIstHour(4).greetingEn, 'Good Night');
    assert.equal(getGreetingForIstHour(6).greetingEn, 'Good Morning');
  });
});

describe('Smart Bangla Panjika astronomical engine (West Bengal Drik/Lahiri)', () => {
  it('calculates Chaitra Sankranti (14 Apr 2026) and Pahela Boishakh (15 Apr 2026)', () => {
    const sankranti = computePanjikaDay('2026-04-14');
    assert.equal(sankranti.bengaliMonthBn, 'চৈত্র');
    assert.equal(sankranti.isSankranti, true);

    const boishakh = computePanjikaDay('2026-04-15');
    assert.equal(boishakh.bengaliMonthBn, 'বৈশাখ');
    assert.equal(boishakh.bengaliDateFull, '১ বৈশাখ ১৪৩৩ বঙ্গাব্দ');
    assert.ok(boishakh.festivals.some((f) => f.title.includes('পহেলা বৈশাখ')));
  });

  it('identifies Amavasya, Kali Puja night, sunrise/sunset, monthly grid, and 12-month summary', () => {
    const amavasyaDay = computePanjikaDay('2026-10-10');
    assert.equal(amavasyaDay.isAmavasya, true);
    assert.equal(amavasyaDay.tithi.name, 'অমাবস্যা');
    assert.ok(amavasyaDay.sunriseIst.includes('AM'));
    assert.ok(amavasyaDay.sunsetIst.includes('PM'));

    const novMonth = getMonthDays(2026, 11);
    assert.equal(novMonth.length, 30);
    const kaliPujaDay = novMonth.find((d) => d.date === '2026-11-08');
    assert.ok(kaliPujaDay);
    assert.ok(kaliPujaDay.festivals.some((f) => f.isTempleSpecial && f.title.includes('কালী পূজা')));

    const yearSummary = getYearSummary(2026);
    assert.equal(yearSummary.length, 12);

    const upcoming = getUpcomingEvents('2026-10-01', 45);
    assert.ok(upcoming.length >= 2);
    assert.equal(toBengaliDigits(1433), '১৪৩৩');
  });
});

describe('chatPrompt smart intent, memory & verified knowledge', () => {
  it('separates greetings, casual, general knowledge, website, and temple intents cleanly', () => {
    assert.equal(classifyChatIntent('Hi'), 'greeting');
    assert.equal(classifyChatIntent('হ্যালো, কেমন আছো?'), 'greeting');
    assert.equal(classifyChatIntent('ধন্যবাদ'), 'casual');
    assert.equal(classifyChatIntent('ভারতের রাজধানী কী?'), 'general_knowledge');
    assert.equal(classifyChatIntent('Explain photosynthesis in simple words'), 'general_knowledge');
    assert.equal(classifyChatIntent('মন্দির কখন খোলা থাকে?'), 'temple');
    assert.equal(classifyChatIntent('পঞ্জিকা অনুযায়ী আজকের তিথি কী?'), 'temple');
    assert.equal(classifyChatIntent('Where can I download the Android APK?'), 'website');

    // Follow-up context memory resolution
    const gkHistory = normalizeChatHistory([
      { role: 'visitor', content: 'ভারতের রাজধানী কী?' },
      { role: 'helper', content: 'ভারতের রাজধানী নয়াদিল্লি।' },
    ]);
    assert.equal(gkHistory.length, 2);
    assert.equal(gkHistory[1].role, 'model');
    assert.equal(classifyChatIntent('এর জনসংখ্যা কত?', gkHistory), 'general_knowledge');

    const templeHistory = normalizeChatHistory([
      { role: 'visitor', content: 'কালী পূজা কবে?' },
      { role: 'helper', content: '৮ নভেম্বর ২০২৬ কালী পূজা।' },
    ]);
    assert.equal(classifyChatIntent('কখন শুরু হবে?', templeHistory), 'temple');
  });

  it('never leaks priest/temple info on greetings or general knowledge prompts', () => {
    const hiReply = matchVerifiedTempleKnowledge({ question: 'Hi', botName: 'HELPER OF BURUKALIMATA' });
    assert.ok(hiReply.length > 0);
    assert.equal(hiReply.includes('পুরোহিত'), false);
    assert.equal(hiReply.includes('রবীন্দ্রনাথ'), false);

    const gkReply = matchVerifiedTempleKnowledge({
      question: 'আপেক্ষিকতা তত্ত্ব কী?',
      botName: 'HELPER OF BURUKALIMATA',
    });
    assert.equal(gkReply, '');

    const gkPrompt = buildChatbotSystemInstruction({
      botName: 'HELPER OF BURUKALIMATA',
      language: 'bn',
      intent: 'general_knowledge',
      config: DEFAULT_CONFIG,
    });
    assert.equal(gkPrompt.includes('রবীন্দ্রনাথ'), false);

    const templeReply = matchVerifiedTempleKnowledge({
      question: 'মন্দিরের প্রধান পুরোহিত কে?',
      config: DEFAULT_CONFIG,
    });
    assert.ok(templeReply.includes(DEFAULT_CONFIG.priest));
  });

  it('maps 429 rate-limit errors to a helpful Bengali message', () => {
    const res = mapAiErrorMessage(new Error('429 RESOURCE_EXHAUSTED: Rate exceeded'));
    assert.equal(res.status, 429);
    assert.ok(res.message.includes('অনুগ্রহ করে'));
  });
});

describe('geminiClient throttling, dedupe & exponential retry', () => {
  it('enforces burst spacing and sliding window quotas', () => {
    resetRateLimitState();
    const first = checkAndRecordThrottle('test-user', { windowMs: 10000, maxRequests: 2, minSpacingMs: 500 }, 1000);
    assert.equal(first.allowed, true);

    const burst = checkAndRecordThrottle('test-user', { windowMs: 10000, maxRequests: 2, minSpacingMs: 500 }, 1200);
    assert.equal(burst.allowed, false);
    assert.equal(burst.reason, 'burst');

    const second = checkAndRecordThrottle('test-user', { windowMs: 10000, maxRequests: 2, minSpacingMs: 500 }, 1600);
    assert.equal(second.allowed, true);

    const windowExceeded = checkAndRecordThrottle('test-user', { windowMs: 10000, maxRequests: 2, minSpacingMs: 500 }, 2200);
    assert.equal(windowExceeded.allowed, false);
    assert.equal(windowExceeded.reason, 'quota_window');
  });

  it('deduplicates concurrent in-flight calls and retries transient 429 errors', async () => {
    resetRateLimitState();
    let sharedExecutions = 0;
    const [a, b] = await Promise.all([
      dedupeInFlight('same-key', async () => {
        sharedExecutions += 1;
        await new Promise((r) => setTimeout(r, 15));
        return 'ok';
      }),
      dedupeInFlight('same-key', async () => {
        sharedExecutions += 1;
        return 'should-not-run';
      }),
    ]);
    assert.equal(a, 'ok');
    assert.equal(b, 'ok');
    assert.equal(sharedExecutions, 1);

    let attempts = 0;
    const retryResult = await withGeminiRetry(
      async () => {
        attempts += 1;
        if (attempts < 2) throw new Error('429 RESOURCE_EXHAUSTED');
        return 'recovered';
      },
      { maxRetries: 2, baseDelayMs: 10, maxDelayMs: 25 }
    );
    assert.equal(retryResult, 'recovered');
    assert.equal(attempts, 2);

    let badAttempts = 0;
    await assert.rejects(async () => {
      await withGeminiRetry(
        async () => {
          badAttempts += 1;
          throw new Error('400 INVALID_ARGUMENT');
        },
        { maxRetries: 2, baseDelayMs: 10, maxDelayMs: 25 }
      );
    });
    assert.equal(badAttempts, 1);
  });

  it('builds deduplicated candidate keys, step_list history, and maps timeouts cleanly', () => {
    assert.equal(FAST_CHAT_MODEL, 'gemini-3.5-flash-lite');

    const keys = buildCandidateApiKeys('  admin-k  ', '  env-k ');
    assert.deepEqual(keys, [
      { source: 'admin_key', key: 'admin-k' },
      { source: 'aistudio_env', key: 'env-k' },
    ]);

    const dedupedKeys = buildCandidateApiKeys('same-key', 'same-key');
    assert.deepEqual(dedupedKeys, [{ source: 'admin_key', key: 'same-key' }]);
    assert.deepEqual(buildCandidateApiKeys('', '  '), []);

    const steps = buildInteractionInputFromHistory(
      [
        { role: 'user', parts: [{ text: 'ভারতের রাজধানী কী?' }] },
        { role: 'model', parts: [{ text: 'নয়াদিল্লি।' }] },
      ],
      'জনসংখ্যা কত?'
    );
    assert.equal(steps.length, 3);
    assert.equal(steps[0].type, 'user_input');
    assert.equal(steps[1].type, 'model_output');
    assert.equal(steps[2].type, 'user_input');
    assert.equal(steps[2].content[0].text, 'জনসংখ্যা কত?');

    const abortErr = mapAiErrorMessage(new Error('AbortError: operation aborted due to deadline'));
    assert.equal(abortErr.status, 503);
    assert.ok(abortErr.message.includes('সময়'));
  });
});

describe('aiBrain protected-content lock, safe auto-fix & rollback', () => {
  it('protects temple history, dates, priest info & allows rollback of approved changes', () => {
    assert.equal(isProtectedFieldPath('config.about').isProtected, true);
    assert.equal(isProtectedFieldPath('config.amavasya.date').isProtected, true);
    assert.equal(isProtectedFieldPath('config.priest').isProtected, true);
    assert.equal(isProtectedFieldPath('config.notice').isProtected, false);

    const mockDb = {
      site_config: [{ id: 1, config: mergeConfig(DEFAULT_CONFIG, { notice: 'পুরানো বিজ্ঞপ্তি', priest: 'রবীন্দ্রনাথ চক্রবর্তী' }) }],
      faq_entries: [],
      website_sections: [],
      chatbot_knowledge: [],
      ai_brain_proposals: [] as AiBrainProposal[],
      ai_brain_history: [],
      ai_brain_logs: [],
      admin_notifications: [],
    } as unknown as DbState;

    const protectedProposal: AiBrainProposal = {
      id: 'p1',
      targetType: 'site_config',
      targetId: '1',
      fieldPath: 'config.priest',
      title: 'Change priest name',
      reason: 'Test',
      beforeValue: 'রবীন্দ্রনাথ চক্রবর্তী',
      afterValue: 'Other Priest',
      isProtected: true,
      protectedCategory: 'priest_info',
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    const blocked = applyProposalChange(mockDb, protectedProposal, 'ai-brain@auto-safe', 'auto_applied');
    assert.equal(blocked.ok, false);
    assert.equal(mockDb.site_config[0].config.priest, 'রবীন্দ্রনাথ চক্রবর্তী');

    const safeProposal: AiBrainProposal = {
      id: 'p2',
      targetType: 'site_config',
      targetId: '1',
      fieldPath: 'config.notice',
      title: 'Fix typo in notice',
      reason: 'Spelling fix',
      beforeValue: 'পুরানো বিজ্ঞপ্তি',
      afterValue: 'সংশোধিত বিজ্ঞপ্তি',
      isProtected: false,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    mockDb.ai_brain_proposals.push(safeProposal);

    const applied = applyProposalChange(mockDb, safeProposal, 'ai-brain@auto-safe', 'auto_applied');
    assert.equal(applied.ok, true);
    assert.ok(applied.historyEntry);
    assert.equal(mockDb.site_config[0].config.notice, 'সংশোধিত বিজ্ঞপ্তি');

    const rolledBack = rollbackHistoryChange(mockDb, applied.historyEntry.id, 'admin@temple.org');
    assert.equal(rolledBack.ok, true);
    assert.equal(mockDb.site_config[0].config.notice, 'পুরানো বিজ্ঞপ্তি');
    assert.equal(safeProposal.status, 'rolled_back');

    const duplicateRollback = rollbackHistoryChange(mockDb, applied.historyEntry.id, 'admin@temple.org');
    assert.equal(duplicateRollback.ok, false);
  });
});
