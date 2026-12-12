import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Type } from '@google/genai';
import type { DbState } from './db';
import { GEMINI_MODEL, createGeminiClient, getGeminiUsageSnapshot, withGeminiRetry } from './geminiClient';
import { computePanjikaDay, getCurrentIstYmd } from './panjika';
import { safeUrl } from '../src/lib/constants';

export type ProtectedCategory =
  | 'temple_history'
  | 'religious_rules'
  | 'priest_info'
  | 'important_dates'
  | 'financial_contact';

export interface AiBrainSettings {
  autoScanEnabled: boolean;
  autoSafeFixEnabled: boolean;
  lastAutoScanAt: string | null;
  lastScanStatus: 'ok' | 'warning' | 'error' | null;
  lastScanSummary: string | null;
}

export interface AiBrainIssue {
  id: string;
  severity: 'info' | 'warning' | 'critical';
  category: 'spelling' | 'outdated_date' | 'broken_link' | 'duplicate' | 'incomplete' | 'layout' | 'system';
  title: string;
  description: string;
  targetField: string;
  isProtected: boolean;
  detectedAt: string;
  resolved: boolean;
}

export interface AiBrainProposal {
  id: string;
  targetType: 'site_config' | 'faq_entry' | 'website_section' | 'chatbot_knowledge';
  targetId: string;
  fieldPath: string;
  title: string;
  reason: string;
  beforeValue: string;
  afterValue: string;
  isProtected: boolean;
  protectedCategory?: ProtectedCategory;
  status: 'pending' | 'approved' | 'rejected' | 'auto_applied' | 'rolled_back';
  createdAt: string;
  decidedAt?: string | null;
  decidedBy?: string | null;
}

export interface AiBrainHistoryEntry {
  id: string;
  proposalId: string;
  targetType: AiBrainProposal['targetType'];
  targetId: string;
  fieldPath: string;
  title: string;
  beforeValue: string;
  afterValue: string;
  appliedBy: string;
  appliedAt: string;
  rolledBackAt: string | null;
  rolledBackBy: string | null;
}

export interface AiBrainResearchReport {
  id: string;
  topic: string;
  summary: string;
  sources: { title: string; url: string }[];
  createdAt: string;
  requestedBy: string;
}

export interface AiBrainHealthCheck {
  checkedAt: string;
  overallStatus: 'healthy' | 'degraded';
  checks: {
    name: string;
    status: 'ok' | 'warn' | 'error';
    latencyMs: number | null;
    detail: string;
  }[];
  geminiRateTelemetry: ReturnType<typeof getGeminiUsageSnapshot>;
}

export interface AiBrainLog {
  id: string;
  level: 'info' | 'warn' | 'error';
  action: string;
  detail: string;
  createdAt: string;
}

export function isProtectedFieldPath(fieldPath: string): { isProtected: boolean; category?: ProtectedCategory } {
  const f = fieldPath.toLowerCase();
  if (f.includes('about') || f.includes('history')) return { isProtected: true, category: 'temple_history' };
  if (f.includes('priest') || f.includes('assistant')) return { isProtected: true, category: 'priest_info' };
  if (f.includes('amavasya') || f.includes('puja') || f.includes('templehours')) {
    return { isProtected: true, category: 'important_dates' };
  }
  if (f.includes('email') || f.includes('phone') || f.includes('address') || f.includes('social')) {
    return { isProtected: true, category: 'financial_contact' };
  }
  if (f.includes('faq') || f.includes('knowledge')) {
    return { isProtected: true, category: 'religious_rules' };
  }
  return { isProtected: false };
}

export function appendAiLog(db: DbState, level: AiBrainLog['level'], action: string, detail: string) {
  db.ai_brain_logs.unshift({
    id: crypto.randomUUID(),
    level,
    action,
    detail,
    createdAt: new Date().toISOString(),
  });
  if (db.ai_brain_logs.length > 200) db.ai_brain_logs.length = 200;
}

export function addAdminNotification(db: DbState, type: string, message: string, targetId?: string | null) {
  db.admin_notifications.unshift({
    id: crypto.randomUUID(),
    type,
    message,
    actor_id: 'ai-brain',
    target_id: targetId ?? null,
    read: false,
    created_at: new Date().toISOString(),
  });
  if (db.admin_notifications.length > 100) db.admin_notifications.length = 100;
}

function getFieldValueFromSiteConfig(db: DbState, fieldPath: string): string {
  const cfg = db.site_config[0]?.config;
  if (!cfg) return '';
  if (fieldPath === 'config.notice') return cfg.notice || '';
  if (fieldPath === 'config.lead') return cfg.lead || '';
  if (fieldPath === 'config.about') return cfg.about || '';
  if (fieldPath === 'config.pujaLabel') return cfg.pujaLabel || '';
  if (fieldPath === 'config.pujaAt') return cfg.pujaAt || '';
  if (fieldPath === 'config.amavasya.date') return cfg.amavasya?.date || '';
  if (fieldPath === 'config.amavasya.time') return cfg.amavasya?.time || '';
  if (fieldPath === 'config.amavasya.note') return cfg.amavasya?.note || '';
  if (fieldPath === 'config.priest') return cfg.priest || '';
  if (fieldPath === 'config.assistant') return cfg.assistant || '';
  return '';
}

function setFieldValueOnSiteConfig(db: DbState, fieldPath: string, value: string): boolean {
  const row = db.site_config[0];
  if (!row) return false;
  const cfg = row.config;
  if (fieldPath === 'config.notice') cfg.notice = value;
  else if (fieldPath === 'config.lead') cfg.lead = value;
  else if (fieldPath === 'config.about') cfg.about = value;
  else if (fieldPath === 'config.pujaLabel') cfg.pujaLabel = value;
  else if (fieldPath === 'config.pujaAt') cfg.pujaAt = value;
  else if (fieldPath === 'config.amavasya.date') cfg.amavasya.date = value;
  else if (fieldPath === 'config.amavasya.time') cfg.amavasya.time = value;
  else if (fieldPath === 'config.amavasya.note') cfg.amavasya.note = value;
  else if (fieldPath === 'config.priest') cfg.priest = value;
  else if (fieldPath === 'config.assistant') cfg.assistant = value;
  else return false;
  return true;
}

export function applyProposalChange(
  db: DbState,
  proposal: AiBrainProposal,
  actorEmail: string,
  mode: 'approved' | 'auto_applied'
): { ok: boolean; error?: string; historyEntry?: AiBrainHistoryEntry } {
  if (mode === 'auto_applied' && proposal.isProtected) {
    return { ok: false, error: 'Protected temple content requires explicit Admin approval.' };
  }

  let currentValue = '';
  let applied = false;

  if (proposal.targetType === 'site_config') {
    currentValue = getFieldValueFromSiteConfig(db, proposal.fieldPath);
    applied = setFieldValueOnSiteConfig(db, proposal.fieldPath, proposal.afterValue);
  } else if (proposal.targetType === 'faq_entry') {
    const faq = db.faq_entries.find((f) => f.id === proposal.targetId);
    if (faq) {
      currentValue = proposal.fieldPath === 'question' ? faq.question : faq.answer;
      if (proposal.fieldPath === 'question') faq.question = proposal.afterValue;
      else faq.answer = proposal.afterValue;
      applied = true;
    }
  } else if (proposal.targetType === 'website_section') {
    const sec = db.website_sections.find((s) => s.id === proposal.targetId);
    if (sec) {
      currentValue = sec.content;
      sec.content = proposal.afterValue;
      sec.updated_at = new Date().toISOString();
      applied = true;
    }
  } else if (proposal.targetType === 'chatbot_knowledge') {
    const kb = db.chatbot_knowledge.find((k) => k.id === proposal.targetId);
    if (kb) {
      currentValue = kb.content;
      kb.content = proposal.afterValue;
      applied = true;
    }
  }

  if (!applied) {
    return { ok: false, error: 'Target field no longer exists.' };
  }

  const now = new Date().toISOString();
  proposal.status = mode;
  proposal.decidedAt = now;
  proposal.decidedBy = actorEmail;

  const historyEntry: AiBrainHistoryEntry = {
    id: crypto.randomUUID(),
    proposalId: proposal.id,
    targetType: proposal.targetType,
    targetId: proposal.targetId,
    fieldPath: proposal.fieldPath,
    title: proposal.title,
    beforeValue: currentValue || proposal.beforeValue,
    afterValue: proposal.afterValue,
    appliedBy: actorEmail,
    appliedAt: now,
    rolledBackAt: null,
    rolledBackBy: null,
  };
  db.ai_brain_history.unshift(historyEntry);
  if (db.ai_brain_history.length > 100) db.ai_brain_history.length = 100;

  appendAiLog(db, 'info', mode === 'auto_applied' ? 'Safe Auto-Fix Applied' : 'Proposal Approved', `${proposal.title} (${actorEmail})`);
  return { ok: true, historyEntry };
}

export function rollbackHistoryChange(
  db: DbState,
  historyId: string,
  actorEmail: string
): { ok: boolean; error?: string } {
  const entry = db.ai_brain_history.find((h) => h.id === historyId);
  if (!entry) return { ok: false, error: 'History snapshot not found.' };
  if (entry.rolledBackAt) return { ok: false, error: 'This change has already been rolled back.' };

  let restored = false;
  if (entry.targetType === 'site_config') {
    restored = setFieldValueOnSiteConfig(db, entry.fieldPath, entry.beforeValue);
  } else if (entry.targetType === 'faq_entry') {
    const faq = db.faq_entries.find((f) => f.id === entry.targetId);
    if (faq) {
      if (entry.fieldPath === 'question') faq.question = entry.beforeValue;
      else faq.answer = entry.beforeValue;
      restored = true;
    }
  } else if (entry.targetType === 'website_section') {
    const sec = db.website_sections.find((s) => s.id === entry.targetId);
    if (sec) {
      sec.content = entry.beforeValue;
      sec.updated_at = new Date().toISOString();
      restored = true;
    }
  } else if (entry.targetType === 'chatbot_knowledge') {
    const kb = db.chatbot_knowledge.find((k) => k.id === entry.targetId);
    if (kb) {
      kb.content = entry.beforeValue;
      restored = true;
    }
  }

  if (!restored) return { ok: false, error: 'Unable to restore snapshot to target.' };

  entry.rolledBackAt = new Date().toISOString();
  entry.rolledBackBy = actorEmail;
  const prop = db.ai_brain_proposals.find((p) => p.id === entry.proposalId);
  if (prop) prop.status = 'rolled_back';

  appendAiLog(db, 'warn', 'Rollback Executed', `${entry.title} restored by ${actorEmail}`);
  return { ok: true };
}

export async function runWebsiteScan(
  db: DbState,
  apiKey: string,
  actorEmail: string
): Promise<{
  issuesCount: number;
  proposalsCount: number;
  autoAppliedCount: number;
  summary: string;
}> {
  const nowIso = new Date().toISOString();
  const todayIst = getCurrentIstYmd();
  const cfg = db.site_config[0]?.config;
  const issues: AiBrainIssue[] = [];
  const newProposals: AiBrainProposal[] = [];

  if (cfg) {
    // 1. Outdated Amavasya check
    if (cfg.amavasya?.date && cfg.amavasya.date < todayIst) {
      // Find next Amavasya from verified astronomical Panjika
      let nextAmavDate = '';
      for (let i = 0; i <= 35; i++) {
        const dStr = new Date(Date.now() + i * 86400000 + 330 * 60000).toISOString().slice(0, 10);
        const pDay = computePanjikaDay(dStr, db.temple_special_hours);
        if (pDay.isAmavasya) {
          nextAmavDate = pDay.date;
          break;
        }
      }
      issues.push({
        id: crypto.randomUUID(),
        severity: 'warning',
        category: 'outdated_date',
        title: 'অমাবস্যা পূজার তারিখটি পুরোনো হয়ে গেছে',
        description: `সাইটের অমাবস্যা কার্ডে ${cfg.amavasya.date} তারিখটি রয়েছে, যা বর্তমান তারিখের (${todayIst}) আগের।`,
        targetField: 'config.amavasya.date',
        isProtected: true,
        detectedAt: nowIso,
        resolved: false,
      });
      if (nextAmavDate && !db.ai_brain_proposals.some((p) => p.fieldPath === 'config.amavasya.date' && p.status === 'pending')) {
        newProposals.push({
          id: crypto.randomUUID(),
          targetType: 'site_config',
          targetId: '1',
          fieldPath: 'config.amavasya.date',
          title: 'পরবর্তী অমাবস্যার তারিখে আপডেট (পঞ্জিকা ভিত্তিক)',
          reason: `স্মার্ট বাংলা পঞ্জিকা গণনা অনুযায়ী পরবর্তী অমাবস্যা ${nextAmavDate} তারিখে। এটি গুরুত্বপূর্ণ পূজার তারিখ হওয়ায় অ্যাডমিনের অনুমোদন প্রয়োজন।`,
          beforeValue: cfg.amavasya.date,
          afterValue: nextAmavDate,
          isProtected: true,
          protectedCategory: 'important_dates',
          status: 'pending',
          createdAt: nowIso,
        });
      }
    }

    // 2. Video URL validation & duplicate detection
    const seenVideos = new Set<string>();
    for (const v of cfg.videos || []) {
      const clean = safeUrl(v.url);
      if (!clean) {
        issues.push({
          id: crypto.randomUUID(),
          severity: 'critical',
          category: 'broken_link',
          title: `অবৈধ ভিডিও লিংক: ${v.title || '(শিরোনামহীন)'}`,
          description: `ভিডিও URL টি সঠিক নয় বা কাজ করছে না (${v.url})।`,
          targetField: 'config.videos',
          isProtected: false,
          detectedAt: nowIso,
          resolved: false,
        });
      } else if (seenVideos.has(clean)) {
        issues.push({
          id: crypto.randomUUID(),
          severity: 'info',
          category: 'duplicate',
          title: `ডুপ্লিকেট ভিডিও লিংক শনাক্ত হয়েছে`,
          description: `"${v.title || clean}" ভিডিওটি তালিকায় একাধিকবার রয়েছে।`,
          targetField: 'config.videos',
          isProtected: false,
          detectedAt: nowIso,
          resolved: false,
        });
      } else {
        seenVideos.add(clean);
      }
    }

    // 3. Incomplete essential fields
    if (!cfg.about || cfg.about.trim().length < 40) {
      issues.push({
        id: crypto.randomUUID(),
        severity: 'warning',
        category: 'incomplete',
        title: 'মন্দিরের পরিচিতি তথ্য অসম্পূর্ণ',
        description: 'About অংশের লেখাটি খুবই সংক্ষিপ্ত। ভক্তদের জন্য আরও তথ্য যুক্ত করা যেতে পারে।',
        targetField: 'config.about',
        isProtected: true,
        detectedAt: nowIso,
        resolved: false,
      });
    }

    // 4. Duplicate FAQ detection
    const faqSet = new Set<string>();
    for (const f of db.faq_entries) {
      const norm = f.question.trim().toLowerCase();
      if (faqSet.has(norm)) {
        issues.push({
          id: crypto.randomUUID(),
          severity: 'info',
          category: 'duplicate',
          title: 'ডুপ্লিকেট FAQ প্রশ্ন পাওয়া গেছে',
          description: `"${f.question}" প্রশ্নটি একাধিকবার যুক্ত করা হয়েছে।`,
          targetField: `faq_entries:${f.id}`,
          isProtected: false,
          detectedAt: nowIso,
          resolved: false,
        });
      }
      faqSet.add(norm);
    }

    // 5. Gallery caption & Index HTML responsive meta check
    const missingCaptions = db.gallery.filter((g) => !g.title?.trim()).length;
    if (missingCaptions > 0) {
      issues.push({
        id: crypto.randomUUID(),
        severity: 'info',
        category: 'incomplete',
        title: `${missingCaptions}টি গ্যালারি ছবির ক্যাপশন নেই`,
        description: 'ছবির ক্যাপশন থাকলে অ্যাক্সেসিবিলিটি ও সার্চ দৃশ্যমানতা বাড়ে।',
        targetField: 'gallery',
        isProtected: false,
        detectedAt: nowIso,
        resolved: false,
      });
    }

    try {
      const indexHtml = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
      if (!indexHtml.includes('name="viewport"')) {
        issues.push({
          id: crypto.randomUUID(),
          severity: 'critical',
          category: 'layout',
          title: 'মোবাইল Viewport মেটা ট্যাগ অনুপস্থিত',
          description: 'index.html এ responsive viewport tag পাওয়া যায়নি।',
          targetField: 'index.html',
          isProtected: false,
          detectedAt: nowIso,
          resolved: false,
        });
      }
    } catch {
      // ignore if index.html unavailable
    }

    // 6. Gemini AI Proofreading & Spelling/Grammar check (single batched JSON call)
    if (apiKey) {
      try {
        const ai = createGeminiClient(apiKey);
        const prompt = `Review the following temple website texts (Bengali and English) ONLY for clear spelling mistakes, typos, or grammatical errors. Do NOT invent changes if the text is already correct. Return ONLY an empty array if nothing needs fixing.

Notice (fieldPath: config.notice): ${JSON.stringify(cfg.notice)}
Lead (fieldPath: config.lead): ${JSON.stringify(cfg.lead)}
About (fieldPath: config.about): ${JSON.stringify(cfg.about.slice(0, 1200))}`;

        const resp = await withGeminiRetry(() =>
          ai.models.generateContent({
            model: GEMINI_MODEL,
            contents: prompt,
            config: {
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    fieldPath: { type: Type.STRING },
                    title: { type: Type.STRING },
                    reason: { type: Type.STRING },
                    beforeValue: { type: Type.STRING },
                    afterValue: { type: Type.STRING },
                  },
                  required: ['fieldPath', 'title', 'reason', 'beforeValue', 'afterValue'],
                },
              },
            },
          })
        );

        const suggestions = JSON.parse((resp.text || '[]').trim()) as {
          fieldPath: string;
          title: string;
          reason: string;
          beforeValue: string;
          afterValue: string;
        }[];

        for (const s of suggestions.slice(0, 5)) {
          const actualBefore = getFieldValueFromSiteConfig(db, s.fieldPath);
          if (!actualBefore || !s.afterValue || s.afterValue.trim() === actualBefore.trim()) continue;
          const prot = isProtectedFieldPath(s.fieldPath);
          issues.push({
            id: crypto.randomUUID(),
            severity: 'info',
            category: 'spelling',
            title: s.title,
            description: s.reason,
            targetField: s.fieldPath,
            isProtected: prot.isProtected,
            detectedAt: nowIso,
            resolved: false,
          });
          const dupPending = db.ai_brain_proposals.some(
            (p) => p.fieldPath === s.fieldPath && p.afterValue === s.afterValue && p.status === 'pending'
          );
          if (!dupPending) {
            newProposals.push({
              id: crypto.randomUUID(),
              targetType: 'site_config',
              targetId: '1',
              fieldPath: s.fieldPath,
              title: s.title,
              reason: s.reason,
              beforeValue: actualBefore,
              afterValue: s.afterValue,
              isProtected: prot.isProtected,
              protectedCategory: prot.category,
              status: 'pending',
              createdAt: nowIso,
            });
          }
        }
      } catch (err) {
        appendAiLog(db, 'warn', 'AI Proofreading Skipped', err instanceof Error ? err.message : 'Gemini API call failed');
      }
    }
  }

  let autoAppliedCount = 0;
  for (const prop of newProposals) {
    db.ai_brain_proposals.unshift(prop);
    if (db.ai_brain_settings.autoSafeFixEnabled && !prop.isProtected) {
      const res = applyProposalChange(db, prop, 'ai-brain@auto-safe', 'auto_applied');
      if (res.ok) autoAppliedCount += 1;
    }
  }
  if (db.ai_brain_proposals.length > 100) db.ai_brain_proposals.length = 100;

  db.ai_brain_issues = issues.slice(0, 100);
  const summary =
    issues.length === 0
      ? 'স্ক্যান সম্পন্ন — কোনো গুরুতর ত্রুটি পাওয়া যায়নি।'
      : `স্ক্যান সম্পন্ন: ${issues.length}টি পর্যবেক্ষণ ও ${newProposals.length}টি নতুন সংশোধন প্রস্তাব পাওয়া গেছে${autoAppliedCount ? ` (${autoAppliedCount}টি নিরাপদ সংশোধন স্বয়ংক্রিয়ভাবে প্রয়োগ হয়েছে)` : ''}।`;

  db.ai_brain_settings.lastAutoScanAt = nowIso;
  db.ai_brain_settings.lastScanStatus = issues.some((i) => i.severity === 'critical')
    ? 'error'
    : issues.length > 0
      ? 'warning'
      : 'ok';
  db.ai_brain_settings.lastScanSummary = summary;

  appendAiLog(db, 'info', 'Website AI Scan', `${summary} (Triggered by ${actorEmail})`);
  if (newProposals.some((p) => p.status === 'pending')) {
    addAdminNotification(db, 'ai_brain_proposal', `AI Website Brain নতুন ${newProposals.filter((p) => p.status === 'pending').length}টি সংশোধন প্রস্তাব তৈরি করেছে — অনুমোদনের জন্য দেখুন।`);
  }

  return {
    issuesCount: issues.length,
    proposalsCount: newProposals.length,
    autoAppliedCount,
    summary,
  };
}

export async function runWebsiteHealthCheck(db: DbState, port: number, apiKey: string): Promise<AiBrainHealthCheck> {
  const checks: AiBrainHealthCheck['checks'] = [];

  const probeLocal = async (name: string, route: string) => {
    const t0 = Date.now();
    try {
      const resp = await fetch(`http://127.0.0.1:${port}${route}`);
      const latencyMs = Date.now() - t0;
      checks.push({
        name,
        status: resp.ok ? 'ok' : 'warn',
        latencyMs,
        detail: `HTTP ${resp.status} · ${latencyMs} ms`,
      });
    } catch (err) {
      checks.push({
        name,
        status: 'error',
        latencyMs: Date.now() - t0,
        detail: err instanceof Error ? err.message : 'Unreachable',
      });
    }
  };

  await probeLocal('Express Backend API (/api/health)', '/api/health');
  await probeLocal('Smart Panjika Engine (/api/panjika/today)', '/api/panjika/today');
  await probeLocal('Authentication Session (/api/auth/session)', '/api/auth/session');

  // Static audio & hero asset verification
  const requiredAssets = [
    'public/audio/temple-bgm.mp3',
    'public/audio/kali-meditation-bgm.mp3',
    'public/audio/aarti-chimes-bgm.mp3',
    'public/maa-kali-idol.jpg',
  ];
  const missingAssets = requiredAssets.filter((p) => !fs.existsSync(path.resolve(process.cwd(), p)));
  checks.push({
    name: 'Temple Media & BGM Assets',
    status: missingAssets.length === 0 ? 'ok' : 'warn',
    latencyMs: null,
    detail: missingAssets.length === 0 ? 'All 3 BGM MP3 tracks & temple images verified on disk' : `Missing: ${missingAssets.join(', ')}`,
  });

  checks.push({
    name: 'Database Persistence (temple-db.json)',
    status: db.site_config.length > 0 ? 'ok' : 'error',
    latencyMs: null,
    detail: `${db.faq_entries.length} FAQs · ${db.gallery.length} Photos · ${db.chatbot_knowledge.length} KB entries`,
  });

  const telemetry = getGeminiUsageSnapshot();
  checks.push({
    name: 'Gemini AI Service & Rate Protection',
    status: apiKey ? (telemetry.rateLimitHits > 3 ? 'warn' : 'ok') : 'warn',
    latencyMs: null,
    detail: apiKey
      ? `API key configured (${telemetry.totalRequests} calls, ${telemetry.retries} retries, ${telemetry.rateLimitHits} rate-limits)`
      : 'No GEMINI_API_KEY configured — offline verified fallback mode active',
  });

  const overallStatus = checks.some((c) => c.status === 'error') ? 'degraded' : 'healthy';
  const result: AiBrainHealthCheck = {
    checkedAt: new Date().toISOString(),
    overallStatus,
    checks,
    geminiRateTelemetry: telemetry,
  };
  db.ai_brain_health = result;
  appendAiLog(db, overallStatus === 'healthy' ? 'info' : 'warn', 'Health Check', `Overall: ${overallStatus}`);
  return result;
}

export async function runAiResearch(
  db: DbState,
  topic: string,
  apiKey: string,
  requestedBy: string
): Promise<{ ok: boolean; report?: AiBrainResearchReport; error?: string }> {
  if (!apiKey) {
    return {
      ok: false,
      error: 'গুগল সার্চসহ AI রিসার্চ চালাতে সার্ভার GEMINI_API_KEY বা অ্যাডমিন AI কী সেট করা প্রয়োজন।',
    };
  }
  const cleanTopic = topic.trim().slice(0, 300);
  if (!cleanTopic) {
    return { ok: false, error: 'অনুগ্রহ করে গবেষণার বিষয়টি লিখুন।' };
  }

  try {
    const ai = createGeminiClient(apiKey);
    const resp = await withGeminiRetry(() =>
      ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: `Research the following topic accurately using Google Search grounding. Provide a clear, structured summary in Bengali (বাংলা) suitable for administrators of Shri Shri Buri Kali Mata Temple, Jiaganj. Only state verified facts backed by search results:\n\nTopic: ${cleanTopic}`,
        config: {
          tools: [{ googleSearch: {} }],
        },
      })
    );

    const summary = (resp.text || '').trim();
    if (!summary) throw new Error('Empty research response');

    const groundingMeta = (resp as unknown as {
      candidates?: { groundingMetadata?: { groundingChunks?: { web?: { title?: string; uri?: string } }[] } }[];
    }).candidates?.[0]?.groundingMetadata;

    const sources: { title: string; url: string }[] = [];
    const seen = new Set<string>();
    for (const chunk of groundingMeta?.groundingChunks || []) {
      const uri = safeUrl(chunk.web?.uri || '');
      if (uri && !seen.has(uri)) {
        seen.add(uri);
        sources.push({ title: chunk.web?.title || uri, url: uri });
      }
    }

    const report: AiBrainResearchReport = {
      id: crypto.randomUUID(),
      topic: cleanTopic,
      summary,
      sources,
      createdAt: new Date().toISOString(),
      requestedBy,
    };
    db.ai_brain_research.unshift(report);
    if (db.ai_brain_research.length > 30) db.ai_brain_research.length = 30;

    appendAiLog(db, 'info', 'AI Research Completed', `${cleanTopic} (${sources.length} sources)`);
    return { ok: true, report };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Research failed';
    appendAiLog(db, 'error', 'AI Research Failed', msg);
    return { ok: false, error: msg };
  }
}
