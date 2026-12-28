import { countryName, distance, formatDate, listNames, placeName, type Unit } from "@/lib/format";
import { PEOPLE_COLORS, TOGETHER_COLOR, type GroupFrame, type GroupPlayer } from "@/replay/group";
import type { Moment, NearMiss } from "@/replay/together";
import { Sign } from "./Sign";
import { UnitSwitch } from "./UnitSwitch";
import { useLocale } from "./useLocale";
import { useUnit } from "./useUnit";
import styles from "./GroupHud.module.css";

const ink = (color: string) => ({ "--ink": color }) as React.CSSProperties;

export function GroupHud({ names, title, player, frame, clean }: {
  names: string[];
  /** Everyone, in words. */
  title: string;
  player: GroupPlayer;
  frame: GroupFrame;
  clean: boolean;
}) {
  const locale = useLocale();
  const [unit] = useUnit();
  const { ended, moment, miss, date } = frame;
  const crowd = names.length > 2;
  /** Who, where it isn't obvious. */
  const who = (people: number[]) => (crowd ? listNames(people.map((i) => names[i])) : null);
  const km = distance(frame.km, locale, unit);

  return (
    <div className={`${styles.hud} ${clean ? styles.clean : ""}`}>
      {ended ? (
        <Ending title={title} crowd={crowd} who={who} player={player} locale={locale} unit={unit} clean={clean} />
      ) : (
        <>
          <div className={styles.top}>
            {moment ? (
              <TogetherSign moment={moment} who={who(moment.people)} locale={locale} />
            ) : miss ? (
              <Sign className={styles.sign}>
                <p>{crowd ? `So close: ${who(miss.people)}` : "So close"}</p>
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
          <ul className={`${styles.key} ${crowd ? styles.crowd : ""}`}>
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

function TogetherSign({ moment, who, locale }: { moment: Moment; who: string | null; locale: string }) {
  const [city, ...others] = moment.cities;
  return (
    <Sign tone="warning" className={styles.sign}>
      <p>{who ? `Together: ${who}` : "Together"}</p>
      <p className={styles.city}>{city?.name ?? "Off the map"}</p>
      <p>
        {others.length > 0 && `and ${others.length} more ${others.length === 1 ? "place" : "places"}, `}
        {length(moment, locale)}
      </p>
    </Sign>
  );
}

function ApartSign({ names, frame, locale, unit }: { names: string[]; frame: GroupFrame; locale: string; unit: Unit }) {
  const [a, b] = frame.people.map((p) => p && (p.destination ?? p.where));
  const flying = frame.people.some((p) => p?.destination);
  const sameCity = !flying && a?.city && a.city.name === b?.city?.name && a.city.country === b.city.country;
  const apart = frame.apart === null ? null : distance(frame.apart, locale, unit);
  return (
    <Sign className={styles.sign}>
      <dl className={frame.people.length > 2 ? styles.compact : styles.people}>
        {frame.people.map((p, i) => (
          <div key={i}>
            <dt>
              <i style={ink(PEOPLE_COLORS[i])} />
              <span>{names[i]}</span>
            </dt>
            <dd>{!p ? "Nothing recorded" : p.destination ? `Flying to ${placeName(p.destination)}` : placeName(p.where)}</dd>
          </div>
        ))}
      </dl>
      {apart && <p>{sameCity ? `Both around ${a.city!.name}` : `${apart.value} ${apart.unit} apart`}</p>}
    </Sign>
  );
}

/** Says who, or null if there are only two people to mean. */
type Who = (people: number[]) => string | null;

function Ending({ title, crowd, who, player, locale, unit, clean }: {
  title: string;
  /** More than two people. */
  crowd: boolean;
  who: Who;
  player: GroupPlayer;
  locale: string;
  unit: Unit;
  clean: boolean;
}) {
  const { together, model } = player;
  const { moments, pairs, nearMisses, closest } = together;
  const everyday = crowd ? null : pairs[0]?.everyday;
  const km = distance(together.km, locale, unit);
  const day = (time: number) => formatDate(model.localDate(time), locale, { day: "numeric", month: "short", year: "numeric" });
  const longest = moments.reduce<Moment | null>((best, m) => (!best || m.hours > best.hours ? m : best), null);

  if (!together.meetings.length) {
    return (
      <Sign className={styles.ending}>
        <div className={styles.scroll}>
        <p>{title}</p>
        <p className={styles.city}>Never in the same place at the same time</p>
        {closest && (
          <p>
            The closest was {who(closest.people) && `${who(closest.people)}, `}
            {gap(closest, locale, unit)}
            {closest.city && ` near ${closest.city.name}`}, on {day(closest.time)}.
          </p>
        )}
        {nearMisses.length > 0 && <NearMisses misses={nearMisses} who={who} player={player} day={day} locale={locale} unit={unit} />}
      </div>
    </Sign>
    );
  }

  return (
    <Sign tone="warning" className={styles.ending}>
      <div className={styles.scroll}>
      <p>{title}</p>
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
      {crowd && !clean && (
        <>
          <h2>Who was together most</h2>
          <ul className={styles.pairs}>
            {pairs.map((p) => (
              <li key={p.people.join()}>
                <strong>{who(p.people)}</strong>
                <span>{timeSpan(p.hours, locale)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      {moments.length > 0 && !clean && (
        <>
          <h2>{moments.length === 1 ? "The time you met" : "Times you met"}</h2>
          <ul className={styles.list}>
            {moments.map((m) => (
              <li key={`${m.from} ${m.people.join()}`}>
                <button onClick={() => player.show((m.from + m.to) / 2)}>
                  <strong>{m.cities[0]?.name ?? "Off the map"}</strong>
                  {crowd && <em>{who(m.people)}</em>}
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
      {nearMisses.length > 0 && !clean && <NearMisses misses={nearMisses} who={who} player={player} day={day} locale={locale} unit={unit} />}
    </div>
    </Sign>
  );
}

function NearMisses({ misses, who, player, day, locale, unit }: {
  misses: NearMiss[];
  who: Who;
  player: GroupPlayer;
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
              {who(m.people) && <em>{who(m.people)}</em>}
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
