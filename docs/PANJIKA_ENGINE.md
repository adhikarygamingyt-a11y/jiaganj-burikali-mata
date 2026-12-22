# Panjika & Automated Festival Engine

This guide covers the astronomical Bengali calendar (`server/panjika.ts`) and automated festival manager (`server/festivals.ts`).

## Reference Coordinates & Timezone

Defined in `server/panjika.ts`:

- `JIAGANJ_LAT = 24.2333` (`24.2333° N`)
- `JIAGANJ_LON = 88.2667` (`88.2667° E`)
- `IST_OFFSET_MIN = 330` (`Asia/Kolkata`, `UTC+05:30`, fixed offset with no DST)

## Calculation Methodology (`server/panjika.ts`)

1. **Julian Date & Solar/Lunar Position:** Converts IST timestamps to Julian dates (`toJulianDate`), computes solar and lunar longitudes (`getSunPosition`, `getMoonPosition`), and applies **Lahiri ayanamsa** (`lahiriAyanamsa`) for sidereal alignment.
2. **Rise/Set Calculations:** Computes `getSunriseSunset` and `getMoonriseMoonset` for Jiaganj coordinates.
3. **West Bengal Solar Date:** `getWestBengalSolarDate` determines the Bangla month (`BENGALI_MONTHS` / `BENGALI_MONTHS_EN`), season (`BENGALI_SEASONS`), and Bangabda day.
4. **Panjika Elements:** Computes Tithi (`TITHI_NAMES`), Nakshatra (`NAKSHATRA_NAMES`), Yoga (`YOGA_NAMES`), and Karana (`MOVABLE_KARANAS`), plus Bengali numeral formatting via `toBengaliDigits`.
5. **Known Reference Benchmarks (Verified in `src/lib/templeUtils.test.ts`):**
   - Chaitra Sankranti: `14 April 2026`
   - Pahela Boishakh: `15 April 2026`

## Automated Festival Calendar (`server/festivals.ts`)

- **Auto Roll-Forward:** Advances past festival occurrences so the home banner and Puja countdown remain current.
- **Override Protection:** Admin-created manual overrides (`festival_overrides`) marked `locked: true` or hidden (`visible: false`) are preserved and never overwritten during automatic sync.
- **Optional AI Enrichment:** When `aiEnrichmentEnabled` is true and `GEMINI_API_KEY` is configured, `runAiFestivalVerification` can enrich descriptions using `GEMINI_MODEL` (`gemini-4-hydrogen`). If AI verification fails, the engine falls back safely to computed/manual records without inventing official dates.

## Public & Admin Endpoints

- Public: `GET /api/panjika/today`, `/api/panjika/day`, `/api/panjika/month`, `/api/panjika/year`, `/api/panjika/upcoming`, `/api/festivals/upcoming`
- Admin: `POST /api/festivals/settings`, `POST /api/festivals/override`, `DELETE /api/festivals/override/:id`, `POST /api/festivals/sync`

> **Editorial Note:** Astronomical calculations provide strong local guidance, but final temple Puja announcements should always be confirmed by temple priests and locked via Admin manual overrides before publishing.
