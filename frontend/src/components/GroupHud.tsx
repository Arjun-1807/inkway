import { countryName, distance, formatDate, placeName, type Unit } from "@/lib/format";
import { PEOPLE_COLORS, TOGETHER_COLOR, type DuoFrame, type DuoPlayer } from "@/replay/duo";
import type { Moment, NearMiss } from "@/replay/together";
import { Sign } from "./Sign";
import { FALLBACK_NAMES } from "./TogetherSetup";
import { UnitSwitch } from "./UnitSwitch";
import { useLocale } from "./useLocale";
import { useUnit } from "./useUnit";
import styles from "./DuoHud.module.css";

const ink = (color: string) => ({ "--ink": color }) as React.CSSProperties;

export function DuoHud({ names: given, player, frame, clean }: {
  /** Empty where someone didn't give one. */
  names: [string, string];
  player: DuoPlayer;
  frame: DuoFrame;
  clean: boolean;
}) {
  const locale = useLocale();
  const [unit] = useUnit();
  const { ended, moment, miss, date } = frame;
  const names = given.map((name, i) => name || FALLBACK_NAMES[i]);
  const both = `${given[0] || "You"} and ${given[1] || "your friend"}`;
  const km = distance(frame.km, locale, unit);

  return (
    <div className={`${styles.hud} ${clean ? styles.clean : ""}`}>
      {ended ? (
        <Ending both={both} player={player} locale={locale} unit={unit} clean={clean} />
      ) : (
        <>
          <div className={styles.top}>
            {moment ? (
              <TogetherSign moment={moment} locale={locale} />
            ) : miss ? (
              <Sign className={styles.sign}>
                <p>So close</p>
                <p className={styles.city}>{miss.city?.name ?? "Off the map"}</p>
                <p>{gap(miss, locale, unit)} apart</p>
              </Sign>
            ) : (
              <ApartSign names={names} frame={frame} locale={locale} unit={unit} />
            )}
            <p className={styles.date}>
              {formatDate(date, locale, { day: "numeric", month: "short" })}
              <span>{formatDate(date, locale, { year: "numeric" })}</span>
            </p>
          </div>
          <ul className={styles.key}>
            {!clean && (
              <li className={styles.units}>
                <UnitSwitch />
              </li>
            )}
            {names.map((name, i) => (
              <li key={i}>
                <i style={ink(PEOPLE_COLORS[i])} />
                {name}
              </li>
            ))}
            <li className={styles.shared}>
              <i style={ink(TOGETHER_COLOR)} />
              Together
              <span>
                {timeSpan(frame.hours, locale)}, {km.value} {km.unit}
              </span>
            </li>
          </ul>
        </>
      )}
    </div>
  );
}

function TogetherSign({ moment, locale }: { moment: Moment; locale: string }) {
  const [city, ...others] = moment.cities;
  return (
    <Sign tone="warning" className={styles.sign}>
      <p>Together</p>
      <p className={styles.city}>{city?.name ?? "Off the map"}</p>
      <p>
        {others.length > 0 && `and ${others.length} more ${others.length === 1 ? "place" : "places"}, `}
        {length(moment, locale)}
      </p>
    </Sign>
  );
}

function ApartSign({ names, frame, locale, unit }: { names: string[]; frame: DuoFrame; locale: string; unit: Unit }) {
  const [a, b] = frame.people.map((p) => p.destination ?? p.where);
  const flying = frame.people.some((p) => p.destination);
  const sameCity = !flying && a.city !== null && a.city.name === b.city?.name && a.city.country === b.city.country;
  const apart = distance(frame.apart, locale, unit);
  return (
    <Sign className={styles.sign}>
      <dl className={styles.people}>
        {frame.people.map(({ where, destination }, i) => (
          <div key={i}>
            <dt>
              <i style={ink(PEOPLE_COLORS[i])} />
              {names[i]}
            </dt>
            <dd>{destination ? `Flying to ${placeName(destination)}` : placeName(where)}</dd>
          </div>
        ))}
      </dl>
      <p>{sameCity ? `Both around ${a.city!.name}` : `${apart.value} ${apart.unit} apart`}</p>
    </Sign>
  );
}

function Ending({ both, player, locale, unit, clean }: {
  both: string;
  player: DuoPlayer;
  locale: string;
  unit: Unit;
  clean: boolean;
}) {
  const { together, model } = player;
  const { moments, everyday, nearMisses, closest } = together;
  const km = distance(together.km, locale, unit);
  const day = (time: number) => formatDate(model.localDate(time), locale, { day: "numeric", month: "short", year: "numeric" });
  const longest = moments.reduce<Moment | null>((best, m) => (!best || m.hours > best.hours ? m : best), null);

  if (!together.meetings.length) {
    return (
      <Sign className={styles.ending}>
        <div className={styles.scroll}>
        <p>{both}</p>
        <p className={styles.city}>Never in the same place at the same time</p>
        {closest && (
          <p>
            The closest was {gap(closest, locale, unit)}
            {closest.city && ` near ${closest.city.name}`}, on {day(closest.time)}.
          </p>
        )}
        {nearMisses.length > 0 && <NearMisses misses={nearMisses} player={player} day={day} locale={locale} unit={unit} />}
      </div>
    </Sign>
    );
  }

  return (
    <Sign tone="warning" className={styles.ending}>
      <div className={styles.scroll}>
      <p>{both}</p>
      <p className={styles.city}>{timeSpan(together.hours, locale)} together</p>
      <p>
        {together.days.toLocaleString(locale)} {together.days === 1 ? "day" : "days"}, {km.value} {km.unit} side by side
      </p>
      {everyday && (
        <p className={styles.usual}>
          {everyday.days.toLocaleString(locale)} of those days were at{" "}
          {everyday.places === 1 ? "a place" : `${everyday.places} places`} you share all the time.
        </p>
      )}
      {moments.length > 0 && !clean && (
        <>
          <h2>{moments.length === 1 ? "The time you met" : "Times you met"}</h2>
          <ul className={styles.list}>
            {moments.map((m) => (
              <li key={m.from}>
                <button onClick={() => player.show((m.from + m.to) / 2)}>
                  <strong>{m.cities[0]?.name ?? "Off the map"}</strong>
                  <span>{day(m.from)}</span>
                  <span>
                    {length(m, locale)}
                    {moments.length > 1 && m === longest && ", the longest"}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {nearMisses.length > 0 && !clean && <NearMisses misses={nearMisses} player={player} day={day} locale={locale} unit={unit} />}
    </div>
    </Sign>
  );
}

function NearMisses({ misses, player, day, locale, unit }: {
  misses: NearMiss[];
  player: DuoPlayer;
  day: (time: number) => string;
  locale: string;
  unit: Unit;
}) {
  return (
    <>
      <h2>So close</h2>
      <ul className={styles.list}>
        {misses.map((m) => (
          <li key={m.time}>
            <button onClick={() => player.show((m.from + m.to) / 2)}>
              <strong>{m.city ? fullName(m, locale) : "Off the map"}</strong>
              <span>{day(m.time)}</span>
              <span>{gap(m, locale, unit)} apart</span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

const fullName = (m: NearMiss, locale: string) => `${m.city!.name}, ${countryName(m.city!.country, locale)}`;

/** Phones aren't exact, so neither is this. */
function gap({ km }: NearMiss, locale: string, unit: Unit): string {
  if (unit === "km" && km < 1) return `about ${Math.max(50, Math.round((km * 1000) / 50) * 50)} m`;
  const d = distance(Math.max(0.1, km), locale, unit);
  return `about ${d.value} ${d.unit}`;
}

function timeSpan(hours: number, locale: string): string {
  if (hours > 0 && hours < 1) return `${Math.round(hours * 60)} minutes`;
  const whole = Math.round(hours);
  return `${whole.toLocaleString(locale)} ${whole === 1 ? "hour" : "hours"}`;
}

const length = (m: Moment, locale: string) => (m.days > 1 && m.hours >= 12 ? `${m.days} days` : timeSpan(m.hours, locale));
