# LastSeat

**Twenty buyers. One seat. Which request gets the ticket?**

LastSeat is an interactive cinema booking lab. Look around a 3D theater, pick a seat and send competing HTTP requests. Replay the SQLite transactions and follow one request into Grafana.

![LastSeat booking a seat in Afterlight](docs/demo.gif)

[Desktop](docs/desktop.png) · [Mobile](docs/mobile.png) · [Race result](docs/race.png) · [Dashboard](docs/grafana.png) · [Architecture](docs/architecture.svg)

## Run locally

Start Docker with Linux containers and Compose v2 or newer. From the directory containing `docker-compose.yml`, run the following command. The first run downloads four images.

```sh
docker compose up --build -d --wait
```

1. Open [LastSeat](http://127.0.0.1:8080/), click **Choose seat** and try **Race for D6**. Expand a response to copy its ID and inspect the round-trip time. **My tickets** lists the latest 50 wins in this tab.
2. Open the [Grafana dashboard](http://127.0.0.1:3000/d/lastseat/lastseat). Allow at least two 5-second scrapes for rates. Loki may need another minute on first start.
3. Choose **warning** under Level. Paste the 409 request ID into Search and press Enter. Clear Search before looking for another event.
4. Open **Share screening** in a second tab using the copied URL. Tabs on the same browser origin use BroadcastChannel to trigger a fresh inventory read after a sale. Other browsers need a reload. **New screening** creates a separate inventory.

The stack binds to loopback. Grafana permits local viewers without a login and the simulation can deliberately reject a payment. Keep this setup local. No accounts, real payments or real film data are involved.

## Try the auditorium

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

The API timestamps the database steps with the Node process clock. **Replay this race** orders them and spaces them evenly for playback. The offset above the timeline shows actual elapsed milliseconds since the first recorded lock. Browser round-trip times include network overhead. Select a step to open its request ID in Grafana. Replay reads up to eight races saved per screening in the current tab and never resends a booking.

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
| `npm test` | Builds the app, starts isolated HTTP servers and checks validation, contention, persistence, rollback and metrics. |
| `npm run verify` | Requires Compose. Checks all four services, submits 20 competing requests, exercises rollback, then checks the Prometheus counter and two specific Loki records. |
| `npm run traffic -- 12` | Creates 12 fresh screenings. Each round produces two 201s, a 409, a 400 and an intentional 503. |

The [workflow](.github/workflows/ci.yml) repeats these validation, test and packaging steps on pushes and pull requests. It deploys to the temporary CI runner, runs the integration checks and tears the stack down. No credentials or registry are required.

For an app-only session, stop Compose and use `npm start`. The app writes `cinema.sqlite` in the current directory. Grafana, Loki and payment drills are absent in this mode.

## Why only one buyer wins

![Delivery path, booking transaction and observability](docs/architecture.svg)

The browser's seat map is a snapshot. A stale snapshot cannot grant a second ticket. The [server](src/server.js) runs the following statement inside a short write transaction.

```sql
INSERT INTO tickets VALUES (?, ?, ?)
ON CONFLICT(screening, seat) DO NOTHING
```

The primary key covers the screening and seat. A successful insert commits and returns 201. Zero changed rows mean 409. With drills enabled, an intentional failure after insertion rolls the transaction back and returns 503. A subsequent buyer can take that seat. SQLite serializes writes. The application uses synchronous database calls and targets one small host. The concurrency test uses two connections in one Node process. It does not measure distributed throughput.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | [`/health`](http://127.0.0.1:8080/health) | Reads from the ticket table and reports readiness. |
| GET | [`/api/seats?screening=demo`](http://127.0.0.1:8080/api/seats?screening=demo) | Returns 60 seat codes and the occupied subset, including 19 preset seats. |
| POST | `/api/bookings` | Accepts JSON such as `{"screening":"demo","seat":"D6","client":"A"}`. Clients can be A, B or P01–P20. Add `"simulateFailure":true` to try the rollback on a free seat. |
| GET | [`/metrics`](http://127.0.0.1:8080/metrics) | Exposes HTTP counters, a booking latency histogram and a dropped-log counter. |

## Read the dashboard

![Local traffic run in Grafana](docs/grafana.png)

The four totals reset on application restart. The two charts show request rates and estimated p95 processing time over a trailing 30-second window. Empty charts after idle time are expected. Generate fresh traffic or widen the time range. Animation time is excluded from both the client and server measurements.

[Prometheus](ops/prometheus.yml) pulls metrics from the app over the Compose network. [Telemetry](src/telemetry.js) writes JSON to stdout and batches copies to [Loki](ops/loki.yml). Logs use one stream label. Request IDs stay in the JSON body. The sender is best effort and discards failed batches to keep the booking path independent. A nonzero dropped counter warrants checking `docker compose logs app loki`.

This LogQL query matches the [dashboard](ops/boards/lastseat.json) filters when Level is set to error and Search is set to payment_drill.

```logql
{app="lastseat"} |= "payment_drill" | json | level="error"
```

## Operations

- Check `docker compose ps`, [Prometheus targets](http://127.0.0.1:9090/targets) and [Loki readiness](http://127.0.0.1:3100/ready) if data is missing. Allow Loki to become ready before sending traffic.
- Ports 8080, 3000, 9090 and 3100 must be free. If a port is occupied, stop the conflicting local service or change the host mapping and matching test URLs.
- Run `docker compose down` to stop. The named ticket volume survives. Use a fresh screening for a new demo. Historical telemetry is disposable.
- For a local presentation, **How it works** accepts a name stored in the current browser tab. It stays out of API data and logs.

## Frontend development

With Compose running, use `npm ci` and `npm run dev`. Vite forwards the API, health and metrics routes to port 8080. The production server serves only the files in dist. Rebuild the app container after changing UI code.

The project uses React, TypeScript and Tailwind CSS 4 with the Vite plugin. [components.json](components.json) configures shadcn CLI paths. Reusable primitives live in [components/ui](components/ui), including Card, Spotlight and the lazy SplineScene wrapper. Styles are in [styles/globals.css](styles/globals.css). The alias `@/` points to the repository root. To add an optional UI primitive, run `npx shadcn@latest add separator` from that root. The existing components need no CLI setup.

## Film and interaction

*Afterlight* is fictional. [The hero](components/demo.tsx) combines a procedural mountain panorama, CSS lighting and the [supplied Spline robot scene](https://prod.spline.design/kZDDjO5HuC9GJUM2/scene.splinecode). The 16-second teaser uses a synthesized Web Audio score. Playback starts on demand. Use Escape to exit, or the pause control to stop the poster animation.

The live robot requires access to prod.spline.design and a compatible graphics context. A still frame from the same scene is available locally during loading or if rendering fails. Booking remains independent of the scene. The runtime's WASM helpers, Anton, Space Grotesk and Manrope fonts are bundled locally. UI icons are from Lucide.
