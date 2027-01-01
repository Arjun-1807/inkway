import { PLATFORMS } from "@/components/phone/script";
import { BRAND, REPO_URL } from "@/lib/brand";
import { siteUrl } from "@/lib/site";
import { KEEP_DAYS } from "@/lib/store";

export const dynamic = "force-static";

/** A plain summary for AI assistants, in the format from llmstxt.org. */
export function GET() {
  const site = siteUrl();
  const steps = PLATFORMS.map(
    ({ label, steps }) => `### ${label}\n\n${steps.map((step, i) => `${i + 1}. ${step}`).join("\n")}`,
  ).join("\n\n");

  const text = `# ${BRAND}

> ${BRAND} is a free website that turns a Google Maps Timeline export into an animated map of everywhere someone has been. There is no account.

It is not affiliated with Google, and it can't fetch a Timeline for anyone: people export the file from their own phone and choose it on the site. Timeline has to have been switched on, and days it didn't record can't be shown.

## Pages

- [Home](${site}/): choose or drop a Timeline file, and see how to export one
- [Two people, one map](${site}/together): add a Timeline file from each of two people to see where they were together
- [Rooms](${site}/room): make a room and share its link, so up to six friends can each add their own Timeline
- [Sample map](${site}/map?sample): a made-up year in Lisbon, to try without a file

## How to get the file

These are the steps shown on the site, where "here" means the home page.

${steps}

The monthly files in Semantic Location History from an old Google Takeout also work, all selected at once. Records.json doesn't.

## What the map does

- Replays every trip in date order, coloured by how it was made: on foot, by bicycle, car, train, flight and so on
- Shows distances in kilometres or miles, for everything or for one way of travelling
- Saves the finished replay as a GIF, made in the browser
- Puts two to six people on one map, with the times they were in the same place at the same time in gold, and lists where and when
- Points out near misses, when two people came within about a kilometre without meeting

## Privacy

- The browser strips out Wi-Fi scans, sensor readings and Google's guesses about habits before anything is sent
- Visits, trips and routes go to the server over an encrypted connection, are turned into a map in memory, then dropped
- Two people's files are uploaded separately, and only compared in the browser
- The finished map is kept only in the visitor's browser, unless they add it to a room. It expires after ${KEEP_DAYS} days, is deleted the next time the site is opened, and can be deleted at any time
- Maps in a room are encrypted in the browser and stored for up to 7 days. The key is only in the room's link: the server can't read them, and anyone with the link can
- Vercel counts page views and measures how fast pages load, without cookies. It's sent page addresses, minus anything after the #, and never anything from a Timeline
- Map tiles come from OpenFreeMap, which can tell which areas are being looked at, but not whose trips they are

## Source

- [GitHub](${REPO_URL}): the code for the site and its API
`;
  return new Response(text, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
