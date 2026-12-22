# LastSeat

**Two buyers. One seat. Which request gets the ticket?**

LastSeat is a small cinema booking lab. Click a seat to send two competing HTTP requests. Follow the winner from a SQLite transaction to a printed ticket, then paste the losing request ID into Grafana to find the conflict.

![LastSeat booking a seat in Afterlight](docs/demo.gif)

[Desktop](docs/desktop.png) · [Mobile](docs/mobile.png) · [Race result](docs/race.png) · [Dashboard](docs/grafana.png) · [Architecture](docs/architecture.svg)

## Run locally

Start Docker with Linux containers and Compose v2 or newer. From the directory containing `docker-compose.yml`, run the following command. The first run downloads four images.

```sh
docker compose up --build -d --wait
```

1. Open [LastSeat](http://127.0.0.1:8080/) and choose an available seat. Try **Race for D6**. Expand either response to inspect its ID and round-trip time.
2. Open the [Grafana dashboard](http://127.0.0.1:3000/d/lastseat/lastseat). Allow at least two 5-second scrapes for rates. Loki may need another minute on first start.
3. Choose **warning** under Level. Paste the 409 request ID into Search and press Enter. Clear Search before looking for another event.
4. Open the same screening URL in another tab to compete over the same inventory. **New screening** creates a different namespace. Reload a tab to refresh its inventory.

The stack binds to loopback. Grafana permits local viewers without a login and the simulation can deliberately reject a payment. Keep this setup local. No accounts, real payments or real film data are involved.

## Check the claim

Use Node.js 24 with npm for the commands below. Runtime dependencies are built into Node or bundled locally. No npm install step is needed.

```sh
npm run build
npm test
npm run verify
npm run traffic -- 12
```

| Command | What it checks |
| --- | --- |
| `npm run build` | Parses the server, browser modules and test drivers. There is no compilation step. |
| `npm test` | Starts isolated HTTP servers and checks validation, contention, persistence, rollback and metrics. |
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
| POST | `/api/bookings` | Accepts JSON such as `{"screening":"demo","seat":"D6","client":"A"}`. The second client is B. Add `"simulateFailure":true` to try the rollback on a free seat. |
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

## Art and motion

The fictional film *Afterlight* uses a [procedural canvas landscape](public/sky.js). Its astronaut, Piko, is assembled from primitive meshes in [orbit.js](public/orbit.js). Click Piko to spin or pause motion in the banner. A static SVG covers missing WebGL. The scene respects reduced motion and stops rendering outside the viewport.

The browser bundle contains selected exports from Three.js 0.180.0, packaged with esbuild 0.25.12. See the [MIT notice](public/vendor/THREE-LICENSE.txt). The app has no CDN dependency.
