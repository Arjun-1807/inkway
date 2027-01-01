# Inkway

Upload your Google Maps Timeline and watch everywhere you've been draw itself on a map.

![A replay of a made-up year in Lisbon](docs/screenshot.png)

The person in the screenshot is invented. Their year ships with the project as sample data.

## Run it

You need [uv](https://docs.astral.sh/uv/) and Node 20.9 or later.

```sh
make install
make dev
```

Open http://localhost:3000. The API runs on http://localhost:8008, with docs at `/docs`.
`make test` runs every check that CI does, except the production build.

## Which files work

| Export | File |
| --- | --- |
| Android: Settings, Location, Location services, Timeline, Export | `Timeline.json` |
| iPhone: Google Maps, Your Timeline, Location and privacy settings, Export | `location-history.json` |
| Old Google Takeout | the monthly files in `Semantic Location History`, all selected at once |

`Records.json`, the raw GPS log in old Takeouts, isn't supported.

The landing page acts out the phone steps on a drawn phone. The steps and the taps that go with them
are in `frontend/src/components/phone/script.ts`.

## How it works

1. **The browser trims the file** (`frontend/src/lib/prepare.ts`). A phone export also contains
   Wi-Fi scans, sensor readings and place IDs. Only visits, trips and routes are kept, then
   compressed and sent.
2. **The API turns it into a replay** (`backend/app`). It reads all three formats, works out how
   each stretch was travelled, repairs mislabelled flights, and finds city names and time zones
   from a bundled list. It doesn't store the file and logs only point counts.
3. **The browser plays it** (`frontend/src/replay`). The replay is kept in IndexedDB so a refresh
   doesn't need another upload. It expires after 7 days (`KEEP_DAYS` in `frontend/src/lib/store.ts`)
   and is deleted the next time the site is opened.

Inside `frontend/src/replay`:

| File | What it does |
| --- | --- |
| `clock.ts` | Maps playback time to real time. Days away play slower and flights get fixed screen time. |
| `camera.ts` | Plans every camera shot before playback starts, so the view depends only on the time. |
| `trails.ts` | Draws the trails in WebGL. |
| `model.ts` | Indexes one date range for fast lookup. |
| `playback.ts` | The map and its controls. It doesn't depend on React. |
| `player.ts` | Plays one person's replay on it. |
| `group.ts` | Plays up to six people's replays on it, on one clock. |
| `together.ts` | Finds when people were in the same place. |

`backend/app/schemas.py` defines the replay format. `frontend/src/replay/types.ts` mirrors it, so
change them together. The same goes for the travel modes in `replay.py` and `modes.ts`.

## Deploy

**API on Render.** Create a Blueprint from this repository; it reads `render.yaml`. Any host that
runs a Dockerfile works too, using `backend/Dockerfile`.

**Site on Vercel.** Import the repository, set the root directory to `frontend`, and set
`NEXT_PUBLIC_API_URL` to the address of the API. It's read at build time, so redeploy after
changing it.

`robots.txt`, `sitemap.xml` and `llms.txt` use the production address that Vercel provides. On another
host, set `SITE_URL`, for example `https://example.com`.

To see visitor counts and load timings, turn on Web Analytics and Speed Insights in the Vercel
project, then redeploy. `frontend/src/lib/insights.ts` cuts the part after the `#` off every address
sent, so room keys stay in the browser.

Then set `INKWAY_CORS_ORIGINS` on the API to the address of the site, and `INKWAY_REDIS_URL` to a
Redis database if you want rooms. The other settings are in
`backend/.env.example`.

Render's free plan sleeps when idle, and the next visitor waits up to a minute. The site wakes the
API as soon as the page opens, which hides most of that wait.

## Looking at one way of travelling

Click a row in the map key to show only those routes, and click it again to show everything. Before
playing, it shows all of them at once. The km and mi buttons in the key change every distance, and
the choice is remembered in the browser.

## Two people on one map

`/together` takes a Timeline file from each person. Each file goes through the API on its own, and
the two maps are only ever compared in the browser. `/together?sample` shows an invented pair.

`together.ts` checks where both people were every five minutes:

- **Together** means within 200 m for at least 20 minutes, or moving along together for 10. Phones
  can be a street out, so the site says "same place, same time", not that they met.
- Places they share on eight or more days, such as a home or an office, are counted but not listed.
- **So close** lists up to three times they came within a kilometre without meeting. Neighbours
  who do that often aren't listed.

Playback is quick while they're apart and slows down when they're together. The pair is saved like a
single map: in this browser, for 7 days. There's no GIF of a shared map yet.

## Rooms

`/room` is for friends on their own devices. One person makes a room and sends the link; up to six
people add their maps, and anyone in the room can play them together.

- **The server can't read a stored map.** A link looks like `/room#<id>.<key>`. Browsers don't send
  the part after the `#`, so the key never reaches the site or the API. Each name and map is
  encrypted with it in the browser (AES-GCM, `frontend/src/lib/rooms.ts`) before it's stored. The
  Timeline file itself still passes through the API once, to be drawn, like on the landing page.
- **The link is the only protection.** Anyone who has it can open every map in the room.
- **Rooms last 7 days**, then Redis deletes them. People can take out their own map, and whoever
  made the room can remove anyone or close it. The tokens for that are kept in `localStorage`, and
  the server only has their hashes.
- A map over 2 MB is cut to its latest years before it goes in.

Rooms need a Redis database, set as `INKWAY_REDIS_URL` on the API (`backend/app/rooms.py`). Without
it, making a room says rooms aren't switched on, and the rest works as before. `make dev` keeps
rooms in memory. There's no limit on how many rooms one visitor can make.

## Sharing and deleting

The share icon appears at the top right once the replay has finished. It asks for consent, then
records the whole replay for the chosen dates as a GIF (`frontend/src/replay/record.ts`). It's made
in the browser and handed to the device's share sheet or saved. Long replays are sped up to about
16 seconds. **Delete map** removes the saved map.

## Security policy

`frontend/src/proxy.ts` sends a Content Security Policy that limits which scripts run and which
servers the page can contact. Add any new outside service there, or the browser will block it.

## Keep your own export out of git

`.gitignore` covers `Timeline*.json` in the project root and a `private/` folder. Tests and the
samples use invented data only. `backend/scripts/make_sample.py` regenerates the sample, and
`make_friend_sample.py` the friend on `/together?sample`.

## Credits

Map tiles by [OpenFreeMap](https://openfreemap.org), data © [OpenStreetMap](https://www.openstreetmap.org/copyright)
contributors. City names from [GeoNames](https://www.geonames.org), CC BY 4.0. Sample routes from
[OSRM](https://project-osrm.org).
