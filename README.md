![LastSeat](docs/house.svg)

[![LastSeat CI](https://github.com/mertyerturun/LastSeat/actions/workflows/ci.yml/badge.svg)](https://github.com/mertyerturun/LastSeat/actions/workflows/ci.yml)

**Twenty buyers. One seat. Which request gets the ticket?**

LastSeat is an interactive cinema booking lab. Look around a 3D theater, pick a seat and send competing HTTP requests. Replay the SQLite transactions and follow one request into Grafana.

![LastSeat booking a seat in Afterlight](docs/demo.gif)

[Visual identity](docs/identity.md) · [Desktop](docs/desktop.png) · [Mobile](docs/mobile.png) · [Race result](docs/race.png) · [Dashboard](docs/grafana.png) · [Architecture](docs/architecture.svg)

## Cinema Plus

The first visit plays a short, skippable logo animation. Escape or Tab dismisses it. Reduced motion and direct screening links bypass it. Switch between Turkish and English before choosing seats, as changing the language reloads the page. The footer replays the intro.

[Seat selection](docs/plus-seats.png) · [Manager dashboard](docs/plus-manager.png)

### Try a booking

1. Select an upcoming screening. Compare occupancy with the suggested alternative. Choose F3 to add F4 on the same sofa, then add E5. At the standard fare, two Duo tickets at ₺260 and one VIP at ₺310 cost **₺830** before extras. Classic seats carry no surcharge. Duo adds ₺40 per person and VIP adds ₺90.
2. Open the order review. The server reserves the entire selection for five minutes or until showtime, whichever comes first. Open the same screening in another browser to see the held seats. Editing releases the hold. If a browser disappears, the deadline frees the seats.
3. Confirm, then open Cinema Club. Each ticket earns one point per full ₺10 of its fare, excluding concessions. Cancellations remove those points. Bronze, Silver, Gold and Platinum start at 0, 50, 125 and 250 points. Choose a card finish on this browser. Only scanned and admitted screenings count toward the annual collection, once per screening.

### Run the box office

Register a member, then run the following command on the Compose host with the registered username in place of `demo_user`. Windows users with PowerShell 7 can also open [Yonetici.cmd](Yonetici.cmd).

```sh
npm run manager -- demo_user grant
```

Reload the signed-in page and open **Manager** or `/#manager`. Managers and gate staff have separate permissions. No account gets manager access by default. Remove access with `npm run manager -- demo_user revoke`.

The panel refreshes every five seconds. Sales and the heat map cover seven days by issue date in Istanbul. Ticket revenue excludes cancelled tickets, private screenings, race simulations and concessions. Entries and cancellations are daily counts. The date selector controls the programme. A manager can pause and resume sales for upcoming screenings. Active holds block a pause.

### Follow a request

Open [Jaeger](http://127.0.0.1:16686/), select service `lastseat` and search for `POST /api/bookings`. The `X-Trace-Id` response header identifies the request. Expand its SQLite span to see database timing. Grafana evaluates the [booking availability alert](ops/provisioning/alerting/availability.yml) every ten seconds with a 30-second pending period. No external contact point is configured.

Run `npm run load` against Compose to create a local `performance.md` with p50, p95, p99 and throughput. CI writes the same report to the job summary.

### Publish and verify the container

After CI passes, a maintainer can run [Publish image to GHCR](https://github.com/mertyerturun/LastSeat/actions/workflows/publish.yml) manually on `main`. The [workflow](.github/workflows/publish.yml) tests the code and pushes `ghcr.io/mertyerturun/lastseat:<full-commit-sha>` using the workflow token. It pulls the image, checks its revision label, runs it by digest and verifies that `GET /health` returns `status: ok`. The job summary records the tag and digest. Package visibility is independent of repository visibility.

## Deployment experiment

The default mode serves the cinema interface and ten HTTP paths for the API and operations. For the four-route experiment alone, set `CORE_ONLY=1` in a local `.env` and run `docker compose up --build -d --wait`. The root page and six extension paths return 404. Run `npm ci` and `npm run verify` with Node 24 to test the API and telemetry. Remove the setting and run `docker compose up -d --wait` to restore the interface.

The core experiment uses four routes. Read availability with `/api/seats`, compete for the same seat with `/api/bookings`, check database readiness with `/health` and observe counters with `/metrics`. Accounts, ticket verification and staff entry extend that experiment. The optional phone scanner runs separately on the host.

[Docker Compose](docker-compose.yml) starts the application and its monitoring services. [GitHub Actions](.github/workflows/ci.yml) builds and tests the code, packages the image, starts a temporary stack, then verifies actual traffic in Prometheus, Grafana, Loki and Jaeger before cleanup. The public repository contains no hosted cinema or live ticket data.

## Run locally

Start Docker with Linux containers and Compose v2 or newer. From the directory containing `docker-compose.yml`, run the following command. The first run downloads the container images.

```sh
docker compose up --build -d --wait
```

1. Open [LastSeat](http://127.0.0.1:8080/), click **Get tickets**, open **Race lab** and run a duel for any available seat. Expand a response to copy its ID and inspect the round-trip time. Guests can open **My tickets** to see up to 50 wins in the current tab.
2. Open the [Grafana dashboard](http://127.0.0.1:3000/d/lastseat/lastseat). Allow at least two 5-second scrapes for rates. Loki may need another minute on first start.
3. Choose **warning** under Level. Paste the 409 request ID into Search and press Enter. Clear Search before looking for another event.
4. Open **Share screening** in a second tab using the copied URL. Tabs on the same browser origin use BroadcastChannel to trigger a fresh inventory read after a sale. Visible seat maps also poll every six seconds. **New screening** creates a separate inventory.

The stack binds to loopback. Grafana permits local viewers without a login and the simulation can deliberately reject a payment. Keep this setup local. Cinema Club accounts are local. Films and payments are fictional.

## Book tickets

![Choosing showtimes and seats](docs/buy.png)

Each film offers four screenings per day over seven days in Istanbul time. The same date, film and slot share inventory across browsers. Older private links continue to use their original inventory. Visible seat maps refresh automatically while you are choosing seats. The server checks availability again at checkout.

Pick up to eight seats. **Sit together** ranks continuous groups of two to five seats using the selected viewing preference and excludes groups that cross the aisle. Choose a fare per seat and optional concessions for the order. [Review the total](docs/review.png) and confirm to issue [one ticket per seat](docs/orders.png). All prices are fictional. No card details or payment are required.

The server validates seats and quantities, calculates the price and issues the entire group inside one SQLite transaction. A competing sale rolls back the whole group. HTTP 201 counts successful booking requests in the dashboard. A group order produces one such request for multiple admissions.

## Three films

Use the arrows on the poster or select a film below it. Each film has a 16-second teaser with a different Web Audio score. Switching films changes the poster, auditorium lighting, projection, inventory and ticket. Pause the poster to stop motion or enable reduced motion in your system settings.

| Film | Screen | Screenings | Preview |
| --- | --- | --- | --- |
| Afterlight | 01 | 11:00 · 14:15 · 17:30 · 20:30 | [Interactive android](docs/desktop.png) |
| Nightshift | 02 | 12:15 · 15:45 · 19:15 · 22:45 | [Neon rain](docs/nightshift.png) · [Auditorium](docs/screen-02.png) |
| Sunward | 03 | 10:30 · 13:45 · 17:15 · 20:00 | [Sunset flight](docs/sunward.png) · [Auditorium](docs/screen-03.png) |

![Nightshift with rain and neon lighting](docs/nightshift.png)

Try booking D6 on two different screens. Return to the original film and D6 stays booked. The [catalogue](lib/films.ts) keeps existing Afterlight keys unchanged and reserves the suffixes `-ls02` and `-ls03` for the other two screens. The existing SQLite key enforces one ticket per seat per screening. **Share screening** copies the current film and seat inventory. **New screening** keeps the film and starts a fresh programme.

![Sunward in the third auditorium](docs/screen-03.png)

## Cinema Club

### Ticket checks and cancellations

In **My tickets**, choose **Souvenir poster** on any pass to download a 1080 × 1620 PNG. Your browser combines the film artwork with the date, time, screen and seat. The poster contains no QR code, admission token or account details.

| Afterlight | Nightshift | Sunward |
| :---: | :---: | :---: |
| ![Afterlight poster](docs/afterlight-print.png) | ![Nightshift poster](docs/nightshift-print.png) | ![Sunward poster](docs/sunward-print.png) |

Open **My tickets** and tap the QR on a pass to enlarge it. **Check ticket status** opens the local verification page. Opening the link only checks status. Only signed-in gate staff can choose **Girişi onayla** to admit one person. A normal Cinema Club membership grants no entry privileges. A confirmed ticket is marked **USED** in the wallet, still occupies its seat and cannot be cancelled or admitted again. SQLite serializes entry and cancellation. On a loopback installation, use the same computer to open it. A phone resolves 127.0.0.1 to the phone itself.

Before a screening starts, use **Cancel ticket** and confirm the seat. Members need the owning account. Guests need the original private receipt in their tab. Cancelling removes only that admission and releases the seat in the same SQLite transaction. Other tickets remain valid. The old code keeps reporting cancellation even after resale. Achievements are derived from remaining tickets. No real payment or refund is processed.

![Example ticket wallet with QR codes](docs/qr-wallet.png)

[Sign in](http://127.0.0.1:8080/#login) · [Register](http://127.0.0.1:8080/#register) · [Member tickets](docs/wallet.png) · [Mobile profile](docs/profile-mobile.png)

![The Cinema Club entrance](docs/sign-in.png)

Try a race as a guest. Before closing the tab, register or sign in and choose **Save to account** on the profile. Transfers require the complete ticket code stored in that tab. They work once per ticket. Older tickets without race details show the transfer date and the Guest label. They cannot prove a Rush or Rollback.

Signed-in wins go straight into the SQLite volume. In **Edit profile**, choose one of six avatars, a display name and a preferred seat. The next screening selects that seat if available. Open **My tickets** and follow a screening link to revisit its seat map.

![Example profile after two wins](docs/cinema-club.png)

| Achievement | Unlock condition |
| --- | --- |
| First Blood | Collect a winning ticket. |
| Against All Odds | Win a Rush with 20 distinct buyers. |
| Front Row | Win in row A. |
| Comeback | Win as B after A's simulated payment fails in the same race. |
| Cinephile | Collect ten tickets. |

Use a demo-only password of 12–128 characters. Usernames accept 3–24 ASCII letters, digits or underscores. There is no email or password recovery. The server stores salted scrypt verifiers and hashed session tokens. A seven-day HttpOnly cookie identifies the session. **Sign out** revokes it. Guest ticket codes, passwords and cookies are private. Keep SQLite files out of source control.

## Try the auditorium

Select **Immersive**, **Balanced** or **Relaxed** once to move the camera, highlight the suggested seat and update its ticket preview and measurements. A preview does not book a seat. Confirm checkout or run a race to issue a ticket. With a fresh map the measured horizontal angles are about 78°, 52° and 42°. Symmetric seats can share readings, and limited availability can produce the same recommendation twice. [View the measurements](docs/viewing-preferences.png).

![Looking toward the screen from D6](docs/auditorium.png)

Use the arrows to move between open seats, drag to turn your head and try the house lights or wide view. The Three.js room loads near the viewport. It renders on camera, lighting, texture or size changes. Seat selection and estimates still work when WebGL is unavailable.

[The sightline model](lib/sightlines.ts) ranks each open seat by its absolute difference from the preferred horizontal screen angle plus 1.3 times the off-center angle. Lower scores win. The preference targets are 76°, 52° and 42°. These are design choices for a fictional hall with a 10.6 m screen.

## Replay a race

| Mode | Requests | Expected outcome on a fresh seat |
| --- | --- | --- |
| Duel | A and B in parallel | One 201, one 409 |
| Rush | P01 through P20 in parallel | One 201, nineteen 409s |
| Rollback | A with a payment drill, then B after HTTP 503 | A rolls back, B commits |

![One failed payment before the next buyer commits](docs/replay.png)

The API timestamps the database steps with the Node process clock. **Replay this race** orders them and spaces them evenly for playback. The offset above the timeline shows actual elapsed milliseconds since the first recorded lock. Browser round-trip times include network overhead. Select a step to open its request ID in Grafana. Replay shows up to eight races and never resends a booking. Guest replays stay in tab storage per screening. Member replays stay in memory until you change screenings, reload or sign out. The ticket archive persists independently.

## Check the claim

Use Node.js 24 with npm for the commands below. Compose installs the frontend build dependencies in a separate build stage. Run npm ci from the project directory for local development.

```sh
npm ci
npm test
npm run verify
npm run traffic -- 12
```

| Command | What it checks |
| --- | --- |
| `npm run build` | Stages the Spline WASM files, checks TypeScript, builds the React bundle and checks Node scripts. |
| `npm test` | Builds the app, starts isolated HTTP servers and checks validation, contention, persistence, rollback, metrics, account isolation, migration and achievement rules. |
| `npm run verify` | Requires Compose. Checks all five services, submits 20 competing requests, exercises rollback, then checks the Prometheus counter, two specific Loki records and a Jaeger trace with its SQLite span. |
| `npm run traffic -- 12` | Creates 12 fresh screenings. Each round produces two 201s, a 409, a 400 and an intentional 503. |

The [workflow](.github/workflows/ci.yml) repeats these validation, test and packaging steps on pushes and pull requests. It deploys to the temporary CI runner, runs the integration checks and tears the stack down. No credentials or registry are required.

For an app-only session, stop Compose and use `npm start`. The app writes `cinema.sqlite` in the current directory. Grafana, Prometheus, Loki, Jaeger and payment drills are absent in this mode.

## Why only one buyer wins

![Delivery path, booking transaction and observability](docs/architecture.svg)

The browser's seat map is a snapshot. A stale snapshot cannot grant a second ticket. The [server](src/server.js) runs the following statement inside a short write transaction.

```sql
INSERT INTO tickets VALUES (?, ?, ?)
ON CONFLICT(screening, seat) DO NOTHING
```

The primary key covers the screening and seat. A successful insert commits and returns 201. Zero changed rows mean 409. With drills enabled, an intentional failure after insertion rolls the transaction back and returns 503. A subsequent buyer can take that seat. SQLite serializes writes. The application uses synchronous database calls and targets one small host. The concurrency test uses two connections in one Node process. It does not measure distributed throughput.

#### Core HTTP experiment

| Method | Path | Purpose |
| --- | --- | --- |
| GET | [`/health`](http://127.0.0.1:8080/health) | Reads from the ticket table and reports readiness. |
| GET | [`/api/seats?screening=demo`](http://127.0.0.1:8080/api/seats?screening=demo) | Returns 60 seat codes and the occupied subset, including 19 preset seats. |
| POST | `/api/bookings` | Accepts JSON such as `{"screening":"demo","seat":"D6","client":"A"}`. Clients can be A, B or P01–P20. Add `"simulateFailure":true` to try the rollback on a free seat. |
| GET | [`/metrics`](http://127.0.0.1:8080/metrics) | Exposes HTTP counters, a booking latency histogram and a dropped-log counter. |

#### Cinema extensions (default mode)

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/programme?date=YYYY-MM-DD&screen=01` | Shows times, available seats, holds and sales status for today or the next six Istanbul dates and screen 01, 02 or 03. |
| POST | `/api/manager` | Requires a manager session. Send `{}` for statistics or supply `action` set to `sales`, `date`, `screening` and boolean `paused` to control sales. Active holds prevent pausing. |
| GET / POST | `/api/account` | GET returns the current profile or a null account. JSON actions include register, login, edit, import, cancel and logout. See [account handlers](src/accounts.js). |
| POST | `/api/verify` | Checks a QR token without changing the ticket. |
| GET / POST | `/api/staff` | Checks the operator session or signs an operator in or out. |
| POST | `/api/check-in` | Confirms one admission with an active operator session. |

## Read the dashboard

![Local traffic run in Grafana](docs/grafana.png)

The four totals reset on application restart. The two charts show request rates and estimated p95 processing time over a trailing 30-second window. Empty charts after idle time are expected. Generate fresh traffic or widen the time range. Animation time is excluded from both the client and server measurements.

[Prometheus](ops/prometheus.yml) pulls metrics from the app over the Compose network. [Telemetry](src/telemetry.js) writes JSON to stdout and batches copies to [Loki](ops/loki.yml). Logs use one stream label. Request IDs stay in the JSON body. The sender is best effort and discards failed batches to keep the booking path independent. A nonzero dropped counter warrants checking `docker compose logs app loki`.

This LogQL query matches the [dashboard](ops/boards/lastseat.json) filters when Level is set to error and Search is set to payment_drill.

```logql
{app="lastseat"} |= "payment_drill" | json | level="error"
```

## Demonstrate a real Grafana alert

Use a disposable Compose project with unused ports. Open [Target availability](http://127.0.0.1:3000/d/lastseat-health/target-availability) on your Grafana port. Wait for UP and Normal. Stop only the app in that project with `docker compose stop app`. Leave Prometheus and Grafana running. A failed scrape changes `up{job="lastseat"}` to zero. The rule evaluates every 10 seconds and must remain true for 30 seconds before firing. Restart with `docker compose start app` and wait for UP and Normal.

[Firing during the outage](docs/alert-firing.png) · [Normal after restart](docs/alert-recovery.png)

This rule monitors reachability of the metrics endpoint. A database failure can affect `/health` independently. No external notification is configured.

## Operations

- Check `docker compose ps`, [Prometheus targets](http://127.0.0.1:9090/targets) and [Loki readiness](http://127.0.0.1:3100/ready) if data is missing. Allow Loki to become ready before sending traffic.
- Default ports are 8080, 3000, 9090, 3100 and 16686. A parallel local stack can use `APP_PORT=8181`, `GRAFANA_PORT=3011`, `PROM_PORT=9111`, `LOKI_PORT=3111`, `JAEGER_PORT=16711` and `COMPOSE_PROJECT_NAME=lastseat-second` on separate lines in a separate checkout’s `.env`. Open Jaeger at http://127.0.0.1:16711 for this stack. Internal ports stay unchanged.
- Run `docker compose down` to stop. The named ticket volume survives. Use a fresh screening for a new demo. Historical telemetry is disposable.
- For a local presentation, **How it works** accepts a name stored in the current browser tab. It stays out of API data and logs.

## Frontend development

With Compose running, use `npm ci` and `npm run dev`. Vite forwards the API, health and metrics routes to the app port (8080 by default). The production server serves only the files in dist. Rebuild the app container after changing UI code.

The project uses React, TypeScript and Tailwind CSS 4 with the Vite plugin. [components.json](components.json) configures shadcn CLI paths. Reusable primitives live in [components/ui](components/ui), including Card, Spotlight and the lazy SplineScene wrapper. Styles are in [styles/globals.css](styles/globals.css). The alias `@/` points to the repository root. To add an optional UI primitive, run `npx shadcn@latest add separator` from that root. The existing components need no CLI setup.

## Film and interaction

All three films are fictional. Nightshift and Sunward use [generated artwork](docs/poster-prompts.md) with procedural Canvas and CSS effects. [The hero](components/demo.tsx) combines a procedural mountain panorama, CSS lighting and the [supplied Spline robot scene](https://prod.spline.design/kZDDjO5HuC9GJUM2/scene.splinecode). Afterlight uses an interactive Spline scene. The animated poster starts automatically when motion is enabled. The teaser starts on demand. Use Escape to exit, or the pause control to stop the poster animation.

The live robot requires access to prod.spline.design and a compatible graphics context. A still frame from the same scene is available locally during loading or if rendering fails. Booking remains independent of the scene. The runtime's WASM helpers, Anton, Space Grotesk and Manrope fonts are bundled locally. UI icons are from Lucide.

### Optional phone checks on trusted Wi-Fi

With Docker running, run `npm run wifi` on the host (Node 24). The default interface is Wi-Fi. For another name use `npm run wifi -- wlan0`. This demo supports private IPv4 /24 networks. Open the printed address on the phone to see **Ready to scan**. Reload the desktop wallet at http://127.0.0.1:8080 and enlarge a ticket. Look for **Scan on the same Wi-Fi**. Staff views refresh valid tickets every 15 seconds. Public phone views have a manual refresh link.

The helper binds port 8089 on the selected address for checks and explicit entry confirmations and on loopback for wallet discovery. It accepts checks from that subnet only. Keep the network trusted because HTTP is unencrypted and anyone with the scan link on that subnet can see ticket status. No router forwarding is needed. Guest Wi-Fi isolation can prevent access. Stop with Ctrl+C. Restart after IP changes and reopen the wallet to refresh old QR images. Without the helper, checks remain on the desktop.



### Gate staff

On the operator computer with the Compose app running, double-click **Gorevli-Kodu.cmd** on Windows or run `npm run staff` in the project directory. For a standalone Node server use `node src/staff.js` with the same DB_FILE. This issues one eight-digit code, valid for ten minutes and five attempts. A new code replaces any unused code. Keep the terminal private.

On a trusted device open the Wi-Fi checker or a QR, select **Görevli girişi**, enter the code and choose **Oturum aç**. The browser stays signed in for four hours. Use the same browser for later scans and **Çıkış yap** when done. The local desktop and Wi-Fi addresses require separate codes. Run `npm run staff -- --revoke` to revoke all gate sessions and codes. No code or staff cookie is embedded in a ticket. This prototype trusts the operator computer and its Docker access. Use only a trusted network because the local HTTP connection does not encrypt the code or session cookie.

### Continuous phone scanner

Run `npm ci` on the host before starting Wi-Fi. With PowerShell 7.4+ on Windows, run `npm run wifi-cert` once before `npm run wifi` for live camera mode. The helper also works without a certificate in photo mode. The command creates a local issuer certificate and IP-specific server key in the ignored .gate-tls folder. The issuer private key is discarded. Do not copy the server key to the phone or include it in a release.

For live scanning, transfer only LastSeat.crt privately to a dedicated test device, verify its SHA-256 fingerprint against the terminal and trust it only for the demo. Remove it afterwards. Use the HTTPS address printed by the helper (port 8443). Do not bypass certificate warnings. The issued server certificate expires in 179 days. Changing the Wi-Fi IP requires a new certificate. HTTP on port 8089 uses a separate session and supports taking a photo for each scan without live video. Use only a trusted network.

Open the base address and sign in to reach /scanner, or select **Tarama paneli** from a verified ticket after signing in. Select **Kamerayı aç** and grant camera permission. Each ticket pauses scanning until confirmed or skipped. After confirmation, show the next QR. A repeated or cancelled ticket cannot be admitted. The count is for the current page. Frames are decoded on-device by jsQR. No image is sent to the server.
