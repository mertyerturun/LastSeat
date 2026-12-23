# LastSeat visual identity

![LastSeat in a dark cinema with one illuminated seat](house.svg)

The four-point cutout in the seat back lets the background show through. In the auditorium illustration, that same shape picks out the one seat still available. On a printed pass it becomes a single ink stamp.

## Artwork

| Use | File |
| --- | --- |
| Dark background | [Lavender seat with white lettering](lastseat-afterlight.svg) |
| Light background or one-colour printing | [Solid ink](lastseat-ink.svg) |
| Tab icon and compact badges | [Seat](../public/mark.svg) |
| Lettering | [Vector outlines](../public/lettering.svg) |

Keep a clear margin of at least half the seat height. Below 110 px of available width, use the seat alone. Keep the star transparent. The upright serif lettering pairs a flared L with a sweeping capital S. Both t’s share a curved foot. Use the original outlines to preserve the contrast between strokes and the spacing around the capitals.

## Film colours

| Film | Seat in navigation | Collector print |
| --- | --- | --- |
| Afterlight | `#C3A5FF` | `#D4B6FF` |
| Nightshift | `#74E7FA` | `#68E7FA` |
| Sunward | `#FFCB86` | `#FFCA82` |

Use ink `#100E18` and paper `#FAF8FF` for the print borders and lettering. Each film keeps its title, genre and screen number visible alongside the colour.

## Type and motion

The name is drawn as paths. Anton sets film titles, Space Grotesk sets labels and show details, and Manrope sets interface text. All three fonts ship with the app.

Hover over the home link or focus it with the keyboard to run a single light sweep. Pausing the show or requesting reduced motion skips the sweep. The ticket checker embeds the two vectors directly so a staff phone can render the identity on the local network.

[Booking interface](../components/ui/brand.tsx) · [Colour and motion](../styles/brand.css) · [Collector prints](../lib/poster.ts)
