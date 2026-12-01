# turner.haus

The landing page for **turner.haus**: an illustrated house on a hill that follows the visitor's
own clock, night → dawn → day → dusk → night. Plain static files for GitHub Pages: no build
step, no external requests, no cookies or tracking.

## How the time logic works

- **Clock.** `scene.js` reads the visitor's local time (`Date`), again every 30 s and whenever the
  tab becomes visible. Nothing is sent anywhere and no location is requested, so the day is a
  fixed, equinox-like one: sunrise 06:00, sunset 19:00, moonrise 19:00, moonset 06:30.
- **Keyframes.** `KEYS` in `scene.js` describes the day at 13 moments: four sky colours (zenith →
  horizon), the colour of the light on the scene, the haze over distant hills, the sun's glow,
  and how much the stars, window lights and clouds show. The current minute is interpolated
  between its two neighbouring keyframes. Colours are mixed in OKLab, so dusk doesn't turn grey.
- **Relighting.** The artwork is drawn once in daylight colours (`ART`). Every piece is recoloured
  as *daylight colour × light colour*, then faded toward the haze by its distance, so one light
  value per keyframe relights the whole scene. Everything lands in CSS custom properties on
  `<html>`; the inline SVG and `style.css` only reference those variables.
- **Sky.** Sun and moon ride one arc (0 = left horizon, 1 = right horizon); the CSS places them
  with `sin()`/`cos()`. The moon shows tonight's real phase, never thinner than a sliver. Windows
  switch on one by one as the evening darkens, and a cat sits on the roof late at night.
- **Phases** (used for labels and the fast-forward button): night 21:00–05:00, dawn 05:00–07:30,
  day 07:30–17:30, dusk 17:30–21:00.
- **Readable text.** Every frame, the script chooses light or dark ink, whichever contrasts better
  with the sky behind the text. During the few mid-tone minutes around dawn and sunset it also
  deepens (or lightens) the upper sky slightly, keeping the text at 4.8:1 or better.
- **No flash, no JS.** The script loads in `<head>`, so the first paint already has the right
  colours. Without JavaScript the page shows dusk (19:10), using the defaults at the top of
  `style.css`.

## Preview locally

```sh
python3 -m http.server 8000      # from the repository root
```

Then open <http://localhost:8000/>. Asset paths are root-absolute (`/style.css`), so serve from
the root. `http.server` has no custom 404 handling, so open `/404.html` directly to see that page.

## Pin the time: `?t=`

| URL | Shows |
| --- | --- |
| `/?t=19:30` | 19:30, held there (24-hour `HH:MM`; `1930` and `7` also work) |
| `/?t=dawn` | named moments: `dawn`, `sunrise`, `morning`, `day`/`noon`, `afternoon`, `sunset`, `dusk`, `evening`, `night`, `midnight` |
| `/?t=nonsense` | ignored; falls back to the live clock |

## Interactions

- Click or tap the sun or moon (or Tab to it and press Enter) to fast-forward to the next phase:
  dawn 06:30 → day 12:00 → dusk 19:30 → night 23:30.
- <kbd>←</kbd>/<kbd>→</kbd> step an hour; <kbd>Esc</kbd> or **Back to now** returns to the live
  (or pinned) time.
- With `prefers-reduced-motion` set, nothing animates and time jumps instead of sweeping.

## Editing notes

- **Tagline:** `index.html` (the `<p class="tagline">` plus the description and `og:`/`twitter:`
  tags). Regenerate `og.png` afterwards: it is a 1200×630 screenshot of `/?t=19:10`.
- **Scene markup** is inline in both `index.html` and `404.html` (`<div class="scene">`), so
  apply art changes to both.
- **Colours:** after editing `KEYS`/`ART`, refresh the no-JS block at the top of `style.css`. Use
  the values `scene.js` writes on `<html>` at `/?t=19:10` (DevTools shows them).
- **Font:** the headings use [Fraunces](https://github.com/undercasetype/Fraunces) (SIL OFL 1.1,
  `fonts/OFL.txt`), as a static instance subset to the heading glyphs (2.7 KB). New letters fall
  back to a system serif; to re-subset with fontTools:

  ```sh
  fonttools varLib.instancer 'Fraunces[SOFT,WONK,opsz,wght].ttf' opsz=144 wght=620 SOFT=100 WONK=0 -o f.ttf
  pyftsubset f.ttf --text='turner.haus Only the cat is home. 404' --layout-features=kern,liga \
    --flavor=woff2 --output-file=fonts/fraunces-haus.woff2
  ```

## Hosting

GitHub Pages, deployed from the root of `main`. `CNAME` holds the custom domain, and `.nojekyll`
serves files as-is. GitHub Pages can't send headers, so a `<meta>` Content-Security-Policy
restricts everything to `'self'` (no inline scripts or styles), with `referrer` set to
`no-referrer`.
