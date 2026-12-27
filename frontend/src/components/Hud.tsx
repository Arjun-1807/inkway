import { memo } from "react";
import { countryName, distance, formatDate, placeName, type Unit } from "@/lib/format";
import type { Model } from "@/replay/model";
import { MODES } from "@/replay/modes";
import type { Frame } from "@/replay/player";
import { Sign } from "./Sign";
import { useLocale } from "./useLocale";
import { useUnit } from "./useUnit";
import styles from "./Hud.module.css";

export function Hud({ model, frame, clean }: { model: Model; frame: Frame; clean: boolean }) {
  const locale = useLocale();
  const [unit, setUnit] = useUnit();
  const { stats, date, where, destination, ended } = frame;
  const place = destination ?? where;
  const total = distance(stats.km, locale, unit);

  return (
    <div className={`${styles.hud} ${clean ? styles.clean : ""}`}>
      <div className={styles.top}>
        {ended ? (
          <Summary model={model} frame={frame} locale={locale} unit={unit} />
        ) : (
          <PlaceSign
            heading={destination ? `Flying to ${placeName(place)}` : placeName(place)}
            country={place.city ? countryName(place.city.country, locale) : ""}
          />
        )}
        {!ended && (
          <p className={styles.date}>
            {formatDate(date, locale, { day: "numeric", month: "short" })}
            <span>{formatDate(date, locale, { year: "numeric" })}</span>
          </p>
        )}
      </div>

      <div className={styles.key}>
        <div className={styles.head}>
          {ended ? (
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
        <ModeKey model={model} km={stats.byMode} active={frame.mode} locale={locale} unit={unit} />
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
  const { stats } = frame;
  const total = distance(stats.km, locale, unit);
  const month = (t: number) => formatDate(model.localDate(t), locale, { month: "short", year: "numeric" });
  const [first, last] = [month(model.from), month(model.to)];
  const rows: [string, string][] = [
    ["Trips", stats.trips.toLocaleString(locale)],
    ["Places", stats.places.toLocaleString(locale)],
    ["Cities", model.cities.length.toLocaleString(locale)],
    ["Countries", model.countries.length.toLocaleString(locale)],
  ];
  return (
    <Sign className={styles.summary}>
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

/** The map key. Each way of travelling keeps its row, so the list doesn't jump about. */
function ModeKey({ model, km, active, locale, unit }: {
  model: Model;
  km: Float64Array;
  active: number;
  locale: string;
  unit: Unit;
}) {
  const totals = model.statsAt(model.clock.duration).byMode;
  const used = MODES.map((mode, i) => ({ ...mode, i })).filter(({ i }) => totals[i] >= 1);
  used.sort((a, b) => totals[b.i] - totals[a.i]);
  return (
    <ul className={styles.modes}>
      {used.map(({ i, label, color }) => {
        const d = distance(km[i], locale, unit);
        return (
          <li key={i} className={active === i ? styles.active : ""}>
            <i
              className={label === "Flight" ? styles.dashed : ""}
              style={{ "--mode": color } as React.CSSProperties}
            />
            {label}
            <span>
              {d.value} {d.unit}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
