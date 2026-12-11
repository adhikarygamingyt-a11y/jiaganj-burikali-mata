import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { formatTime, getTempleStatus } from './hoursUtils';
import { mergeConfig, DEFAULT_CONFIG, safeUrl, parseVideoUrl } from './constants';
import { maskEmail } from './userUtils';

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
    // 2026-10-10T10:00:00Z is 15:30 IST -> Open
    const middayIst = new Date('2026-10-10T10:00:00Z');
    const openStatus = getTempleStatus([], regular, middayIst);
    assert.equal(openStatus.isOpen, true);

    // 2026-10-10T17:00:00Z is 22:30 IST -> Closed
    const lateIst = new Date('2026-10-10T17:00:00Z');
    const closedStatus = getTempleStatus([], regular, lateIst);
    assert.equal(closedStatus.isOpen, false);

    // Special extended midnight hours for 2026-10-10 should keep temple open at 22:30 IST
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

describe('constants & config merging', () => {
  it('merges partial overrides without mutating DEFAULT_CONFIG', () => {
    const merged = mergeConfig(DEFAULT_CONFIG, {
      notice: 'Updated Notice',
      templeHours: { open: '4:30 AM', close: '9:30 PM', note: 'Special' },
    });
    assert.equal(merged.notice, 'Updated Notice');
    assert.equal(merged.templeHours.open, '4:30 AM');
    assert.equal(merged.email, DEFAULT_CONFIG.email);
    assert.notEqual(DEFAULT_CONFIG.notice, 'Updated Notice');
  });

  it('validates safe URLs and rejects javascript/data URLs', () => {
    assert.equal(safeUrl('https://youtube.com/watch?v=9zhZf85YQZs'), 'https://youtube.com/watch?v=9zhZf85YQZs');
    assert.equal(safeUrl('javascript:alert(1)'), '');
    assert.equal(safeUrl('not-a-url'), '');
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
});

describe('userUtils', () => {
  it('masks admin emails cleanly', () => {
    assert.equal(maskEmail('adhikarygamingyt@gmail.com'), 'a**************t@gmail.com');
    assert.equal(maskEmail('ab@temple.org'), 'a*@temple.org');
  });
});
