# turner.haus

The landing page for **turner.haus**: an illustrated house on a hill that keeps the house's own time.
Every visitor sees what it looks like in Washington right now: the light, the season, the holidays
and the weather. Plain static files for GitHub Pages: no build step, no external requests, no cookies
or tracking, and no search indexing.

## Time: the house's clock, not the visitor's

- **Washington time.** `scene.js` reads the wall-clock time and date in `America/Los_Angeles` with
  `Intl.DateTimeFormat`, which knows the PST/PDT rules, so nothing is fetched. (A browser without
  time-zone data falls back to the US rule: DST from the second Sunday of March to the first Sunday of
  November.) It re-renders every minute and whenever the tab becomes visible; the visitor's own time
  zone never matters.
- **Home-time line.** Under the tagline, quietly: `7:42 pm | 23rd of December`. Washington's time
  and date, with no place name, refreshed on each minute and hidden without JavaScript. The bar is a
  thin, `aria-hidden` divider; screen readers hear "7:42 pm, 23rd of December".

## The sun: Seattle's real day, through the year

- **Sun table.** `SUN` in `scene.js` holds 53 weekly rows for Seattle (47.61°N, 122.33°W): civil
  dawn, sunrise, sunset and civil dusk, each the mean of that week's seven dates over a whole leap
  cycle (2025–2028), from NOAA's solar position algorithm. The values are minutes after 00:00 UTC, so
  they carry no DST. The table was generated offline and is not fetched; the generator lives outside
  this repository.
- **Today's sun.** The script interpolates linearly between the two weekly rows around the date, so
  the times move a little every day, then converts them to Washington wall-clock time using the zone
  offset in force at each instant. Checks: Dec 21 gives sunrise 07:54 and sunset 16:21 PST;
  Jun 21 gives 05:12 and 21:11 PDT. Every day is within 1.5 minutes of the exact NOAA computation.
- **Keyframes.** `KEYS` describes the day at 12 moments, each anchored to sunrise, solar noon or
  sunset plus an offset. The offsets stretch with the day's civil twilight (about 31 minutes at the
  equinoxes, 41 in June), so dawn, golden hour, dusk and night track the season. Each keyframe holds
  four sky colours (zenith → horizon), the colour of the light on the scene, the haze over the distant
  hills, the sun's glow, and how much the stars, window lights and clouds show. The current minute is
  interpolated between its two neighbours, with colours mixed in OKLab so dusk doesn't turn grey.
- **Relighting.** The artwork is drawn once in daylight colours (`ART`). Every piece is recoloured
  as *daylight colour × light colour*, then faded toward the haze by its distance, so one light
  value per keyframe relights the whole scene. Everything lands in CSS custom properties on
  `<html>`; the inline SVG and `style.css` only reference those variables.
- **Sky.** The sun rides one arc from sunrise (left horizon) to sunset (right). The moon rises at
  sunset and sets half an hour after sunrise, in its real phase for the date (never thinner than a
  sliver). Windows switch on one by one as the evening darkens.
- **Phases** (labels and the fast-forward button): dawn from about an hour before sunrise, day,
  dusk from about 1½ hours before sunset to 2 hours after, then night. Fast-forward lands just after
  sunrise, at solar noon, early in dusk, and two hours into the night (or mid-night in June).

## The porch light

A lantern by the front door is always lit. By day it glows gently; after dark it throws a pool of warm
light over the porch and the start of the path, and on dry nights a few moths circle it.

## Seasons and holidays (by the Washington date)

| When | What |
| --- | --- |
| Winter, Dec–Feb | the leafy trees turn muted; on snow days (see weather) snow lies on the roof, the porch hood and the chimney, and the ground is dusted |
| Spring, Mar–May | cherry blossom on the round trees, and a few petals drifting down |
| Summer, Jun–Aug | fireflies over the meadow on summer nights |
| Autumn, Sep 22–Nov | the round trees turn (gradually until mid-October), and leaves fall |
| Day after Thanksgiving → Jan 6 | string lights along the gable and the side eave, glowing at dusk and at night (Thanksgiving = the 4th Thursday of November) |
| Oct 15–31 | a pumpkin by the porch steps, a glowing jack-o'-lantern after dark |
| Jul 4, from 15 min after sunset to midnight; Dec 31 23:30 → Jan 1 00:30 | small fireworks over the hills, below the wordmark |

## Weather: Seattle's odds, the same for everyone

- **Rain days.** `WET_DAYS` holds the NOAA 1991–2020 normals for Seattle–Tacoma airport
  (USW00024233): the mean number of days per month with at least 0.01" of precipitation.

  | Jan | Feb | Mar | Apr | May | Jun | Jul | Aug | Sep | Oct | Nov | Dec |
  | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
  | 18.7 | 15.9 | 17.1 | 15.0 | 11.3 | 9.2 | 4.7 | 4.9 | 8.3 | 14.3 | 18.4 | 18.4 |

  A seeded hash of the Washington date (`YYYY-MM-DD`) gives each day one number in [0, 1); the day
  is wet when that number is below *wet days ÷ days in the month*. Every visitor sees the same
  weather all day.
- **Snow days.** In December–February a second hash turns a wet day into a snow day with
  probability *snow days ÷ wet days*, using the (provisional) normals for days with at least 0.1" of
  snowfall: Dec 1.5, Jan 1.4, Feb 1.2. That works out to about four snow days a winter.
- **The look.** Wet days get an overcast sky (flatter, greyer, with misty distant hills), only a few
  stars, a veiled sun or moon, and a couple of windows lit all day. Rain days add drizzle; snow days
  add slow snowflakes and the snowy roof. Rain and snow fade out behind the text.

## Readable text

Every frame, the script chooses light or dark ink, whichever contrasts better with the sky behind
the text (wordmark, tagline and home-time line). When the sky is mid-tone it also deepens (or
lightens) the upper sky slightly, keeping the text at 4.8:1 or better. On snow days the bottom shade
deepens so the footer stays readable over the snowy ground.

## No flash, no JS

The script loads in `<head>`, so the first paint already has the right colours. Without JavaScript
the page shows a clear dusk (the defaults at the top of `style.css`), with no seasonal extras and no
home-time line.

## Preview locally

```sh
python3 -m http.server 8000      # from the repository root
```

Then open <http://localhost:8000/>. Asset paths are root-absolute (`/style.css`), so serve from
the root. `http.server` has no custom 404 handling, so open `/404.html` directly to see that page.

## Testing parameters

All three are optional and combine, e.g. `/?d=2026-12-31&t=23:45&w=snow`. Anything invalid is ignored.

| Parameter | Effect |
| --- | --- |
| `?t=19:30` | pins the Washington time, held there (24-hour `HH:MM`; `1930` and `7` also work) |
| `?t=dawn` | named moments, computed from that day's sun: `dawn`, `sunrise`, `morning`, `day`/`noon`, `afternoon`, `sunset`, `dusk`, `evening`, `night`, `midnight` |
| `?d=2026-07-04` | pins the Washington date (season, holidays, sun times, moon phase, weather); without `?t=` the clock keeps running |
| `?w=clear`, `?w=rain`, `?w=snow` | overrides the day's weather (snow works in any month here) |

## Interactions

- Click or tap the sun or moon (or Tab to it and press Enter) to fast-forward to the next phase.
- <kbd>←</kbd>/<kbd>→</kbd> step an hour; <kbd>Esc</kbd> or **Back to now** returns to the live
  (or pinned) time. Previews keep the date.
- With `prefers-reduced-motion` set, nothing moves and time jumps instead of sweeping. Drizzle stays
  as faint still streaks, snowflakes and fireflies hold still, falling petals and leaves are hidden,
  and the moths and fireworks freeze.

## Editing notes

- **Tagline:** `index.html` (the `<p class="tagline">` plus the description and `og:`/`twitter:`
  tags). Regenerate `og.png` afterwards: a 1200×630 screenshot of `/?d=2026-09-10&t=19:41&w=clear`
  (a clear late-summer dusk) with the home-time line hidden.
- **Scene markup** is inline in both `index.html` and `404.html` (`<div class="scene">`), so
  apply art changes to both. Seasonal pieces are always in the markup, hidden by CSS until
  `scene.js` sets `data-season`, `data-weather`, `data-lights`, `data-pumpkin` or `data-moths` on
  `<html>`. Particles (drizzle, snow, petals, leaves, fireflies, fireworks) are created by the script.
- **Colours:** after editing `KEYS`/`ART`, refresh the no-JS block at the top of `style.css` with
  the values `scene.js` writes on `<html>` at `/?d=2026-09-10&t=19:41&w=clear` (DevTools shows them).
- **Font:** the headings use [Fraunces](https://github.com/undercasetype/Fraunces) (SIL OFL 1.1,
  `fonts/OFL.txt`), as a static instance subset to the heading glyphs (3.2 KB). New letters fall
  back to a system serif; to re-subset with fontTools:

  ```sh
  fonttools varLib.instancer 'Fraunces[SOFT,WONK,opsz,wght].ttf' opsz=144 wght=620 SOFT=100 WONK=0 -o f.ttf
  pyftsubset f.ttf --text='turner.haus Follow the porch light home. 404' --layout-features=kern,liga \
    --flavor=woff2 --output-file=fonts/fraunces-haus.woff2
  ```

## Hosting

GitHub Pages, deployed from the root of `main`. `CNAME` holds the custom domain, and `.nojekyll`
serves files as-is. GitHub Pages can't send headers, so a `<meta>` Content-Security-Policy
restricts everything to `'self'` (no inline scripts or styles), with `referrer` set to
`no-referrer`. Search engines are asked to stay away in the only two ways Pages allows:
`robots.txt` disallows everything, and both pages carry
`<meta name="robots" content="noindex, nofollow, noarchive">` (Pages cannot send `X-Robots-Tag`).
