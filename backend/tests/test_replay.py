import pytest

from app.geo import gazetteer
from app.parsing import parse_export
from app.replay import CAR, FLIGHT, FOOT, STILL, TRAIN, build_replay

from .builders import DUBAI, LISBON, PORTO, TOKYO, activity, android, near, path, visit

HOUR, DAY = 60, 1440  # in minutes, as the builders take


def replay(*segments):
    return build_replay(parse_export(android(*segments)), gazetteer())


def modes_used(r):
    return [p[3] for p in r.points]


def test_flight_labelled_as_a_ferry_is_a_flight():
    r = replay(
        activity(0, 14 * HOUR, LISBON, TOKYO, "IN_FERRY", 11_000_000),
        visit(14 * HOUR, 40 * HOUR, TOKYO),
    )
    assert modes_used(r) == [STILL, FLIGHT]
    assert len(r.trips) == 1
    assert r.trips[0][2] == FLIGHT
    assert r.trips[0][3] == pytest.approx(11_150, rel=0.02)


def test_long_train_ride_stays_a_train():
    r = replay(activity(0, 170, LISBON, near(LISBON, 310), "IN_TRAIN", 330_000))
    assert modes_used(r) == [STILL, TRAIN]


def test_layover_is_kept_but_midair_fixes_are_not():
    def between(a, b, f):
        return a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f

    first = [(i * 30, between(LISBON, DUBAI, i / 14)) for i in range(15)]
    landed = 7 * HOUR
    r = replay(path(*first, (landed + 90, DUBAI), (landed + 11 * HOUR, TOKYO)))
    flights = [t for t in r.trips if t[2] == FLIGHT]
    assert len(flights) == 2
    assert flights[1][0] == (landed + 90) * 60  # leaves after the layover, not on landing
    assert [p[3] for p in r.points] == [STILL, FLIGHT, STILL, FLIGHT]


def test_reappearing_elsewhere_after_days_is_not_a_flight():
    r = replay(path((0, LISBON), (10 * DAY, TOKYO)))
    assert modes_used(r) == [STILL, STILL]
    assert r.trips == []


def test_a_stop_keeps_its_departure_time():
    home, shop = LISBON, near(LISBON, 3)
    r = replay(path((0, home), (30, home), (480, home), (490, shop)))
    assert [p[0] for p in r.points] == [0, 480 * 60, 490 * 60]
    assert r.points[1][3] == STILL
    assert r.points[2][3] == CAR  # 18 km/h, so not on foot


def test_new_trip_does_not_inherit_the_previous_label():
    a, b, c = LISBON, near(LISBON, 5), near(LISBON, 5, 0.6)
    r = replay(activity(0, 10, a, b, "IN_BUS", 5000), path((10, b), (20, c)))
    assert r.points[-1][3] == FOOT


def test_places_merge_and_keep_their_kind():
    r = replay(
        visit(0, 60, LISBON, "HOME"),
        visit(90, 120, PORTO),
        visit(200, 260, near(LISBON, 0.05), "HOME"),
    )
    assert len(r.places) == 2
    assert [s[2] for s in r.stays] == [0, 1, 0]
    assert r.places[0][3] == "home"
    assert [c.name for c in r.cities] == ["Lisbon", "Porto"]


def test_clock_follows_the_traveller():
    r = replay(activity(0, 14 * HOUR, LISBON, TOKYO, "FLYING", 11_000_000))
    assert [z[1] for z in r.zones] == [0, 540]


def test_base_moves_with_the_person_but_not_for_a_holiday():
    lived = [visit(d * DAY, d * DAY + 900, LISBON) for d in range(120)]
    holiday = [visit(d * DAY, d * DAY + 900, TOKYO) for d in range(120, 132)]
    back = [visit(d * DAY, d * DAY + 900, LISBON) for d in range(132, 200)]
    assert len(replay(*lived, *holiday, *back).bases) == 1

    moved = [visit(d * DAY, d * DAY + 900, TOKYO) for d in range(120, 260)]
    bases = replay(*lived, *moved).bases
    assert len(bases) == 2
    assert bases[1][0] == pytest.approx(120 * 86400, abs=3 * 86400)


def test_visits_alone_still_make_a_path():
    r = replay(visit(0, 60, LISBON), visit(300, 400, PORTO))
    assert len(r.points) == 2


@pytest.mark.parametrize(
    ("lat", "lng", "name", "country", "inside"),
    [
        (38.7223, -9.1393, "Lisbon", "PT", True),
        (31.7600, -106.4870, "El Paso", "US", True),  # not Juárez, though it is bigger
        (50.0379, 8.5622, "Frankfurt am Main", "DE", False),  # the airport, outside the city
        (-16.50, 179.99, None, "FJ", None),  # the search has to wrap at the date line
        (0.0, -30.0, None, None, None),  # mid-Atlantic
    ],
)
def test_locate(lat, lng, name, country, inside):
    where = gazetteer().locate(lat, lng)
    if country is None:
        assert where is None
        return
    assert where.city.country == country
    if inside is not None:
        assert (where.city.name, where.inside) == (name, inside)
