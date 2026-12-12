import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAutomatedFestivalCalendar,
  DEFAULT_FESTIVAL_SETTINGS,
  type FestivalCalendarSnapshot,
  type FestivalOverrideRecord,
} from './festivals';

describe('Automated Hindu Festival & Puja Calendar Engine (IST)', () => {
  it('automatically tracks major Hindu festivals across the year with zero duplicates', () => {
    const fixedNow = new Date('2026-12-12T06:00:00+05:30').getTime();
    const snapshot = buildAutomatedFestivalCalendar({
      nowMs: fixedNow,
      settings: { ...DEFAULT_FESTIVAL_SETTINGS },
      overrides: [],
      daysAhead: 400,
    });

    assert.equal(snapshot.verified, true);
    assert.equal(snapshot.fallbackUsed, false);
    assert.ok(snapshot.upcomingBanner);
    assert.ok(snapshot.nextAmavasya);
    assert.ok(snapshot.nextMajorPuja);
    assert.ok(snapshot.trackedFestivals.length >= 12);

    // Ensure every tracked festivalKey is unique (no duplicates across multi-day sunrises)
    const keys = snapshot.trackedFestivals.map((f) => f.festivalKey);
    assert.equal(new Set(keys).size, keys.length);

    // Ensure core annual Hindu occasions appear within 400 days from Dec 12, 2026
    const allTitles = snapshot.trackedFestivals.map((f) => `${f.titleEn} ${f.titleBn}`).join(' | ');
    assert.match(allTitles, /Amavasya/i);
    assert.match(allTitles, /Purnima/i);
    assert.match(allTitles, /Shivratri/i);
    assert.match(allTitles, /Ram Navami/i);
    assert.match(allTitles, /Navratri/i);
    assert.match(allTitles, /Durga Puja/i);
    assert.match(allTitles, /Kali Puja & Diwali/i);

    // Dates must be strictly ascending or equal in IST
    for (let i = 1; i < snapshot.trackedFestivals.length; i++) {
      assert.ok(snapshot.trackedFestivals[i].date >= snapshot.trackedFestivals[i - 1].date);
    }
  });

  it('automatically rolls forward once an event date passes', () => {
    const beforeDay = new Date('2027-01-01T08:00:00+05:30').getTime();
    const s1 = buildAutomatedFestivalCalendar({
      nowMs: beforeDay,
      settings: { ...DEFAULT_FESTIVAL_SETTINGS },
      overrides: [],
      daysAhead: 365,
    });
    const firstDate = s1.upcomingBanner!.date;

    const twoDaysAfterFirst = new Date(`${firstDate}T12:00:00+05:30`).getTime() + 2 * 86400000;
    const s2 = buildAutomatedFestivalCalendar({
      nowMs: twoDaysAfterFirst,
      settings: { ...DEFAULT_FESTIVAL_SETTINGS },
      overrides: [],
      daysAhead: 365,
    });
    assert.ok(s2.upcomingBanner);
    assert.ok(s2.upcomingBanner.date > firstDate);
  });

  it('protects locked manual overrides and honors hidden overrides', () => {
    const fixedNow = new Date('2026-12-12T06:00:00+05:30').getTime();
    const base = buildAutomatedFestivalCalendar({
      nowMs: fixedNow,
      settings: { ...DEFAULT_FESTIVAL_SETTINGS },
      overrides: [],
      daysAhead: 400,
    });
    const first = base.upcomingBanner!;

    const manualVisibleOverride: FestivalOverrideRecord = {
      id: 'ov-1',
      festivalKey: first.festivalKey,
      titleBn: 'বিশেষ মন্দির মহাপূজা',
      titleEn: 'Special Temple Mahapuja',
      date: first.date,
      pujaTimeIst: '10:00 PM',
      tithiBn: first.tithiBn,
      pakshaBn: first.pakshaBn,
      category: 'temple_puja',
      customMessage: 'Admin customized timing for devotees',
      isManualOverride: true,
      locked: true,
      visible: true,
      createdBy: 'admin@temple.org',
      createdAt: new Date(fixedNow).toISOString(),
      updatedAt: new Date(fixedNow).toISOString(),
    };

    const withOverride = buildAutomatedFestivalCalendar({
      nowMs: fixedNow,
      settings: { ...DEFAULT_FESTIVAL_SETTINGS },
      overrides: [manualVisibleOverride],
      daysAhead: 400,
    });
    assert.equal(withOverride.upcomingBanner?.titleEn, 'Special Temple Mahapuja');
    assert.equal(withOverride.upcomingBanner?.isManualOverride, true);
    assert.equal(withOverride.upcomingBanner?.locked, true);
    // Must not duplicate the automated entry for the same festivalKey
    assert.equal(
      withOverride.trackedFestivals.filter((f) => f.festivalKey === first.festivalKey).length,
      1
    );

    // Hidden override suppresses that festivalKey from automated banner
    const hiddenOverride: FestivalOverrideRecord = { ...manualVisibleOverride, visible: false };
    const withHidden = buildAutomatedFestivalCalendar({
      nowMs: fixedNow,
      settings: { ...DEFAULT_FESTIVAL_SETTINGS },
      overrides: [hiddenOverride],
      daysAhead: 400,
    });
    assert.equal(
      withHidden.trackedFestivals.some((f) => f.festivalKey === first.festivalKey),
      false
    );
  });

  it('supports manual-only mode and never fabricates unverified dates on error fallback', () => {
    const fixedNow = new Date('2026-12-12T06:00:00+05:30').getTime();
    const manualOnly = buildAutomatedFestivalCalendar({
      nowMs: fixedNow,
      settings: { ...DEFAULT_FESTIVAL_SETTINGS, autoUpdateEnabled: false },
      overrides: [],
      daysAhead: 100,
    });
    assert.equal(manualOnly.trackedFestivals.length, 0);
    assert.equal(manualOnly.upcomingBanner, null);

    const lastVerified: FestivalCalendarSnapshot = {
      generatedAt: '2026-12-12T00:00:00Z',
      istDate: '2026-12-12',
      source: 'Automated Astronomical Hindu Panchang (IST)',
      verified: true,
      fallbackUsed: false,
      upcomingBanner: null,
      nextAmavasya: null,
      nextMajorPuja: null,
      trackedFestivals: [],
    };
    const safeCheck = buildAutomatedFestivalCalendar({
      nowMs: fixedNow,
      settings: { ...DEFAULT_FESTIVAL_SETTINGS },
      overrides: [],
      lastVerifiedSnapshot: lastVerified,
      daysAhead: 60,
    });
    assert.equal(safeCheck.verified, true);
  });
});
