from decimal import Decimal

import pytest
from httpx import AsyncClient
from pydantic import ValidationError
from pymongo.asynchronous.database import AsyncDatabase

from app.cli import build_parser
from app.cli.common import CliError, localized
from app.models.barbers import BarberCreate
from app.models.common import to_minor
from app.models.services import OfferSet, ServiceCreate, ServiceUpdate
from app.services import barbers as barber_service
from app.services import catalog

NAME = {"ro": "Tuns", "hu": "Hajvágás", "en": "Haircut"}


def make(id: str, price: str = "35", sort_order: int = 0, **extra: object) -> ServiceCreate:
    return ServiceCreate(
        id=id,
        name=NAME,
        category="men",
        duration_minutes=30,
        base_price=Decimal(price),
        sort_order=sort_order,
        **extra,
    )


async def seed(db: AsyncDatabase) -> None:
    await barber_service.create_barber(db, BarberCreate(id="amy", name="Amy"))
    await barber_service.create_barber(db, BarberCreate(id="gone", name="Gone"))
    await catalog.create_service(db, make("haircut", "35.50", 1))
    await catalog.create_service(db, make("beard", "25", 0))
    await catalog.create_service(db, make("shave", "40", 2))
    await catalog.create_service(db, make("retired", "10", 0))
    await catalog.set_offer(db, OfferSet(barber_id="amy", service_id="haircut", price="50"))
    await catalog.set_offer(db, OfferSet(barber_id="amy", service_id="beard", duration_minutes=45))
    await catalog.set_offer(db, OfferSet(barber_id="amy", service_id="retired"))
    await catalog.set_offer(db, OfferSet(barber_id="gone", service_id="beard"))
    await catalog.deactivate_service(db, "retired")
    await barber_service.deactivate_barber(db, "gone")


async def test_list_services_active_ordered_with_public_keys(
    api_client: AsyncClient, mongo_db: AsyncDatabase
):
    await seed(mongo_db)

    items = (await api_client.get("/api/services")).json()

    assert [s["id"] for s in items] == ["beard", "haircut", "shave"]
    assert items[1] == {
        "id": "haircut",
        "name": NAME,
        "description": None,
        "category": "men",
        "duration_minutes": 30,
        "price": 35.5,
        "after_hours_price": None,
    }


async def test_public_services_show_the_after_hours_price(
    api_client: AsyncClient, mongo_db: AsyncDatabase
):
    await seed(mongo_db)
    await catalog.create_service(
        mongo_db, make("late", "60", 3, after_hours_price=Decimal("90.50"))
    )
    await catalog.set_offer(mongo_db, OfferSet(barber_id="amy", service_id="late", price="70"))

    everything = {s["id"]: s for s in (await api_client.get("/api/services")).json()}
    offered = {s["id"]: s for s in (await api_client.get("/api/barbers/amy/services")).json()}

    assert everything["late"]["after_hours_price"] == 90.5 and everything["late"]["price"] == 60.0
    assert everything["beard"]["after_hours_price"] is None
    assert offered["late"]["after_hours_price"] == 90.5 and offered["late"]["price"] == 70.0


async def test_barber_services_use_barber_price_or_base(
    api_client: AsyncClient, mongo_db: AsyncDatabase
):
    await seed(mongo_db)

    items = (await api_client.get("/api/barbers/amy/services")).json()

    assert [(s["id"], s["price"], s["duration_minutes"]) for s in items] == [
        ("beard", 25.0, 45),  # base price, barber's own duration
        ("haircut", 50.0, 30),  # barber's own price, default duration
    ]


async def test_barber_services_unknown_or_inactive_barber(
    api_client: AsyncClient, mongo_db: AsyncDatabase
):
    await seed(mongo_db)

    for barber_id in ("gone", "nobody"):
        response = await api_client.get(f"/api/barbers/{barber_id}/services")
        assert response.status_code == 404
    assert (await api_client.get("/api/barbers/BAD/services")).status_code == 422


async def test_barber_without_offers_has_empty_list(
    api_client: AsyncClient, mongo_db: AsyncDatabase
):
    await barber_service.create_barber(mongo_db, BarberCreate(id="new", name="New"))

    assert (await api_client.get("/api/barbers/new/services")).json() == []


@pytest.mark.parametrize("path", ["/api/services", "/api/barbers/amy/services"])
async def test_no_write_endpoints(api_client: AsyncClient, path: str):
    for method in ("POST", "PUT", "PATCH", "DELETE"):
        assert (await api_client.request(method, path, json={})).status_code == 405


async def test_prices_are_stored_as_bani(mongo_db: AsyncDatabase):
    doc = await catalog.create_service(mongo_db, make("cut", "35.50", after_hours_price="120"))

    stored = await mongo_db.services.find_one({"_id": "cut"})
    assert stored == doc
    assert (stored["base_price_minor"], stored["after_hours_price_minor"]) == (3550, 12000)
    assert "base_price" not in stored


async def test_duplicate_service(mongo_db: AsyncDatabase):
    await catalog.create_service(mongo_db, make("cut"))

    with pytest.raises(catalog.ServiceAlreadyExistsError):
        await catalog.create_service(mongo_db, make("cut"))


async def test_update_service(mongo_db: AsyncDatabase):
    created = await catalog.create_service(mongo_db, make("cut", after_hours_price="120"))

    updated = await catalog.update_service(
        mongo_db, "cut", ServiceUpdate(base_price=Decimal("40.10"), after_hours_price=None)
    )

    assert updated["base_price_minor"] == 4010
    assert updated["after_hours_price_minor"] is None
    assert updated["name"] == NAME
    assert updated["created_at"] == created["created_at"]
    assert await catalog.update_service(mongo_db, "nobody", ServiceUpdate(sort_order=1)) is None


async def test_set_offer_replaces_and_validates_refs(mongo_db: AsyncDatabase):
    await seed(mongo_db)

    await catalog.set_offer(mongo_db, OfferSet(barber_id="amy", service_id="haircut"))

    assert await mongo_db.barber_services.count_documents({"barber_id": "amy"}) == 3
    offer = await catalog.get_offer(mongo_db, "amy", "haircut")
    assert offer.price_minor == 3550  # override removed, back to base price
    with pytest.raises(catalog.UnknownBarberOrServiceError):
        await catalog.set_offer(mongo_db, OfferSet(barber_id="nobody", service_id="beard"))
    with pytest.raises(catalog.UnknownBarberOrServiceError):
        await catalog.set_offer(mongo_db, OfferSet(barber_id="amy", service_id="nothing"))


async def test_get_offer(mongo_db: AsyncDatabase):
    await seed(mongo_db)

    offer = await catalog.get_offer(mongo_db, "amy", "haircut")

    assert (offer.service["_id"], offer.price_minor, offer.duration_minutes) == (
        "haircut",
        5000,
        30,
    )
    assert (await catalog.get_offer(mongo_db, "amy", "beard")).duration_minutes == 45
    assert await catalog.get_offer(mongo_db, "amy", "shave") is None  # not offered
    assert await catalog.get_offer(mongo_db, "amy", "retired") is None  # inactive service


async def test_remove_offer(mongo_db: AsyncDatabase):
    await seed(mongo_db)

    assert await catalog.remove_offer(mongo_db, "amy", "beard") is True
    assert await catalog.remove_offer(mongo_db, "amy", "beard") is False
    assert await catalog.get_offer(mongo_db, "amy", "beard") is None


@pytest.mark.parametrize(
    "overrides",
    [
        {"duration_minutes": 0},
        {"duration_minutes": 7},
        {"duration_minutes": 485},
        {"base_price": "-1"},
        {"base_price": "10.005"},
        {"base_price": "10001"},
        {"after_hours_price": "abc"},
        {"name": {"ro": "Tuns", "hu": "Hajvágás"}},
        {"name": {**NAME, "en": "  "}},
        {"name": {**NAME, "de": "Haarschnitt"}},
        {"description": {"ro": "x", "hu": "x", "en": "x" * 501}},
        {"category": "pets"},
        {"id": "Bad Id"},
        {"extra": 1},
    ],
)
def test_create_validation(overrides: dict):
    base = {
        "id": "cut",
        "name": NAME,
        "category": "men",
        "duration_minutes": 30,
        "base_price": "35",
    }
    with pytest.raises(ValidationError):
        ServiceCreate(**{**base, **overrides})


@pytest.mark.parametrize(
    "body", [{}, {"id": "x"}, {"name": None}, {"base_price": None}, {"active": None}]
)
def test_update_validation(body: dict):
    with pytest.raises(ValidationError):
        ServiceUpdate(**body)


def test_update_allows_clearing_optional_fields():
    update = ServiceUpdate(description=None, after_hours_price=None)

    assert update.model_fields_set == {"description", "after_hours_price"}


@pytest.mark.parametrize("duration", [0, 7, 485])
def test_offer_duration_validation(duration: int):
    with pytest.raises(ValidationError):
        OfferSet(barber_id="amy", service_id="cut", duration_minutes=duration)


def test_to_minor():
    assert [to_minor(Decimal(v)) for v in ("35", "35.5", "35.55", "0")] == [3500, 3550, 3555, 0]


def test_cli_localized_requires_all_languages():
    args = build_parser().parse_args(
        ["services", "update", "cut", "--name-ro", "Tuns", "--name-hu", "Hajvágás"]
    )

    with pytest.raises(CliError):
        localized(args, "name")


def test_cli_offer_parser():
    args = build_parser().parse_args(["offers", "set", "amy", "cut", "--price", "50"])

    assert (args.group, args.command, args.barber_id, args.service_id, args.price) == (
        "offers",
        "set",
        "amy",
        "cut",
        "50",
    )
