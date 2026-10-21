# Jyotish Vault — private Vedic (and Western) astrology

A self-contained astrology app that runs entirely in your browser. Birth details are encrypted on
your device and are never sent anywhere.

## Run it

- **Most private:** download this `vedic/` folder and open `index.html` directly in Chrome, Edge,
  Firefox or Safari. No install, no build, no internet needed.
- Or serve it from any static host over HTTPS (for example GitHub Pages). It still makes no network requests.

## Privacy model

| What | How |
|---|---|
| Storage | One AES-256-GCM ciphertext in `localStorage`. The key comes from your passphrase via PBKDF2-SHA256 with 600,000 iterations and a random salt. The key cannot be extracted and stays in memory only while the vault is unlocked. |
| Network | A Content-Security-Policy blocks every connection, except to `api.anthropic.com` for the optional AI tab. There are no fonts, CDNs, analytics or geocoding services; the city list is built in. |
| Locking | Auto-locks after inactivity (configurable). Locking wipes the decrypted data and every computed reading from memory. |
| Backup | **Settings → Download encrypted backup** gives you the same ciphertext as a file. Without the passphrase nobody can read it, including the developer or any AI. There is no recovery. |
| Optional AI | Off by default. It sends only an *anonymised* chart: signs, houses, whole-number degrees, yogas, and dashas expressed as ages. It never sends name, date, time, place, coordinates or notes. You can preview the exact payload, and nothing is sent until you press **Ask Claude**. It uses your own API key, which is stored inside the encrypted vault. Note that planetary positions could still let someone estimate a birth-date range. |

For maximum assurance, run a local copy you have read, rather than a hosted one that someone could change.

## What it computes (all offline)

- **Astronomy:** planetary positions from the `astronomy-engine` ephemeris (MIT, bundled in `vendor/`).
  Lahiri ayanamsa, mean nodes, whole-sign houses. Historical time zones come from the browser's tz database.
- **Vedic:**
  - D1–D60 divisional charts, dignity, combustion, a strength score, functional benefics/malefics.
  - Over 40 yogas and doshas, Ashtakavarga (BAV/SAV), chara karakas.
  - Vimshottari Maha/Antar/Pratyantar dashas, panchanga, tara bala.
  - Sade Sati and Saturn/Jupiter returns across the lifetime.
- **Readings:**
  - Personality, mind, health (incl. Ayurvedic tendency), career, money, relationships, children,
    education, home, fortune, siblings, travel, spirituality.
  - A chapter-by-chapter life story from the dashas.
  - A present-day forecast: day rating, transits, current periods and the next 12 months.
- **Questions:**
  - Marriage likelihood and windows (dasha plus Jupiter/Saturn double transit), children, career peaks,
    retirement, wealth, property, living abroad, education, health-care periods.
  - Free-text health questions, e.g. "foot pain", answered by mapping the body area through
    Kalapurusha → houses → current transits and dashas.
- **Remedies:**
  - Beej mantras with japa counts, deities, charity and conduct.
  - Gemstones restricted to the chart's functional benefics, plus a list of stones to avoid, with
    affordable alternatives and crystals.
- **Spiritual path:**
  - Moksha indicators (Karakamsa and the 12th from it, moksha houses) and suitable paths.
  - Cautions for intense practices.
  - A month-by-month "Ramp up / Steady / Ground & integrate" guide for somatic and intensive practice.
- **Western:**
  - Tropical zodiac, Uranus/Neptune/Pluto, Placidus houses, aspects, element balance.
  - Current outer-planet transits, secondary progressions, life-cycle milestones (Saturn return, Uranus opposition …).

## Tests

```
node vedic/test/verify.cjs     # ephemeris & table checks (known ingress dates, SAV = 337, Lagna on horizon…)
node vedic/test/western.cjs    # Placidus cusp ordering, known tropical positions
node vedic/test/run.cjs        # full pipeline smoke test
node vedic/test/guidance.cjs   # Q&A, health, remedies, spiritual
```

## Caveats

Astrology describes traditional tendencies, not certainties. The health commentary is not medical
advice, and the app deliberately does not predict lifespan. Calculations follow standard published
methods, but schools differ in some details: node type, ayanamsa, yoga definitions and gemstone rules.
