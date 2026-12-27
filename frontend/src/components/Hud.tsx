import { memo } from "react";
import { countryName, distance, formatDate, placeName, type Unit } from "@/lib/format";
import { totalsFor, type Model } from "@/replay/model";
import { MODES } from "@/replay/modes";
import { SHOWN_KM, type Frame } from "@/replay/player";
import { Sign } from "./Sign";
import { useLocale } from "./useLocale";
import { useUnit } from "./useUnit";
import styles from "./Hud.module.css";

export function Hud({ model, frame, clean, onOnly }: {
  model: Model;
  frame: Frame;
  clean: boolean;
  onOnly: (mode: number | null) => void;
}) {
  const locale = useLocale();
  const [unit, setUnit] = useUnit();
  const { stats, date, where, destination, overview, only } = frame;
  const place = destination ?? where;
  const total = distance(totalsFor(stats, only).km, locale, unit);

  return (
    <div className={`${styles.hud} ${clean ? styles.clean : ""}`}>
      <div className={styles.top}>
        {overview ? (
          <Summary model={model} frame={frame} locale={locale} unit={unit} />
        ) : (
          <PlaceSign
            heading={destination ? `Flying to ${placeName(place)}` : placeName(place)}
            country={place.city ? countryName(place.city.country, locale) : ""}
          />
        )}
        {!overview && (
          <p className={styles.date}>
            {formatDate(date, locale, { day: "numeric", month: "short" })}
            <span>{formatDate(date, locale, { year: "numeric" })}</span>
          </p>
        )}
      </div>

      <div className={styles.key}>
        <div className={styles.head}>
          {overview ? (
            <p>Distance</p>
          ) : (
            <p className={styles.total}>
              {total.value} <span>{total.unit}</span>
            </p>
          )}
          {!clean && (
            <div className={styles.units} role="group" aria-label="Distances in">
              <button aria-pressed={unit === "km"} aria-label="Kilometres" onClick={() => setUnit("km")}>
                km
              </button>
              <button aria-pressed={unit === "mi"} aria-label="Miles" onClick={() => setUnit("mi")}>
                mi
              </button>
            </div>
          )}
        </div>
        <ModeKey
          model={model}
          km={stats.byMode}
          active={frame.mode}
          only={only}
          onOnly={onOnly}
          locale={locale}
          unit={unit}
        />
      </div>
    </div>
  );
}

const PlaceSign = memo(function PlaceSign({ heading, country }: { heading: string; country: string }) {
  return (
    <Sign className={styles.place}>
      <p className={styles.city}>{heading}</p>
      {country && <p className={styles.country}>{country}</p>}
    </Sign>
  );
});

function Summary({ model, frame, locale, unit }: { model: Model; frame: Frame; locale: string; unit: Unit }) {
  const { stats, only } = frame;
  const totals = totalsFor(stats, only);
  const total = distance(totals.km, locale, unit);
  const month = (t: number) => formatDate(model.localDate(t), locale, { month: "short", year: "numeric" });
  const [first, last] = [month(model.from), month(model.to)];
  const rows: [string, string][] = [
    ["Trips", totals.trips.toLocaleString(locale)],
    ["Places", stats.places.toLocaleString(locale)],
    ["Cities", model.cities.length.toLocaleString(locale)],
    ["Countries", model.countries.length.toLocaleString(locale)],
  ];
  // Places and cities aren't tied to how someone got there.
  if (only !== null) rows.length = 1;
  return (
    <Sign className={styles.summary}>
      {only !== null && <p className={styles.picked}>{MODES[only].label}</p>}
      <p className={styles.country}>
        {first === last ? first : `${first} to ${last}`}
      </p>
      <p className={styles.city}>
        {total.value} {total.unit}
      </p>
      <dl>
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </Sign>
  );
}

/** The map key, which also picks one way of travelling. Rows keep their place, so the list doesn't jump about. */
function ModeKey({ model, km, active, only, onOnly, locale, unit }: {
  model: Model;
  km: Float64Array;
  active: number;
  only: number | null;
  onOnly: (mode: number | null) => void;
  locale: string;
  unit: Unit;
}) {
  const totals = model.statsAt(model.clock.duration).byMode;
  const used = MODES.map((mode, i) => ({ ...mode, i })).filter(({ i }) => totals[i] >= SHOWN_KM);
  used.sort((a, b) => totals[b.i] - totals[a.i]);
  return (
    <>
      <ul className={styles.modes} aria-label="Show one way of travelling">
        {used.map(({ i, label, color }) => {
          const d = distance(km[i], locale, unit);
          const faded = only !== null && only !== i;
          return (
            <li key={i} className={`${active === i ? styles.active : ""} ${faded ? styles.faded : ""}`}>
              <button aria-pressed={only === i} onClick={() => onOnly(only === i ? null : i)}>
                <i
                  className={label === "Flight" ? styles.dashed : ""}
                  style={{ "--mode": color } as React.CSSProperties}
                />
                {label}
                <span>
                  {d.value} {d.unit}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {only !== null && (
        <button className={styles.all} onClick={() => onOnly(null)}>
          Show all
        </button>
      )}
    </>
  );
}
