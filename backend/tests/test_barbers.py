import pytest
from httpx import AsyncClient
from pydantic import ValidationError
from pymongo.asynchronous.collection import AsyncCollection
from pymongo.asynchronous.database import AsyncDatabase

from app.cli import build_parser
from app.db import ensure_indexes, slot_index_name
from app.models.barbers import BarberCreate, BarberUpdate
from app.services import barbers as svc
from app.services.availability import BUSY_STATUSES


def make(id: str, name: str, sort_order: int = 0, **extra: object) -> BarberCreate:
    return BarberCreate(id=id, name=name, sort_order=sort_order, **extra)


async def seed(db: AsyncDatabase) -> None:
    await svc.create_barber(db, make("zed", "Zed", 1))
    await svc.create_barber(db, make("amy", "Amy", 1, image_url="https://img.example/a.jpg"))
    await svc.create_barber(db, make("first", "Zoe", 0))
    await svc.create_barber(db, make("gone", "Gone", 0))
    await svc.deactivate_barber(db, "gone")


async def test_list_only_active_ordered(api_client: AsyncClient, mongo_db: AsyncDatabase):
    await seed(mongo_db)

    response = await api_client.get("/api/barbers")

    assert response.status_code == 200
    assert [b["id"] for b in response.json()] == ["first", "amy", "zed"]


async def test_list_items_expose_only_public_keys(api_client: AsyncClient, mongo_db: AsyncDatabase):
    await seed(mongo_db)

    items = (await api_client.get("/api/barbers")).json()

    assert items
    assert all(set(item) == {"id", "name", "image_url"} for item in items)


async def test_get_by_id(api_client: AsyncClient, mongo_db: AsyncDatabase):
    await seed(mongo_db)

    ok = await api_client.get("/api/barbers/amy")
    assert ok.status_code == 200
    assert ok.json() == {"id": "amy", "name": "Amy", "image_url": "https://img.example/a.jpg"}
    for missing in ("gone", "nobody"):
        response = await api_client.get(f"/api/barbers/{missing}")
        assert response.status_code == 404
        assert response.json() == {"detail": "Barber not found"}


@pytest.mark.parametrize("bad", ["UPPER", "a" * 40, "x", "a_b"])
async def test_malformed_id_is_422(api_client: AsyncClient, bad: str):
    assert (await api_client.get(f"/api/barbers/{bad}")).status_code == 422


async def test_path_traversal_id_is_not_served(api_client: AsyncClient, mongo_db: AsyncDatabase):
    await seed(mongo_db)

    response = await api_client.get("/api/barbers/../x")

    assert response.status_code != 200
    assert "Amy" not in response.text


@pytest.mark.parametrize("method", ["POST", "PUT", "DELETE"])
async def test_no_write_endpoints(api_client: AsyncClient, method: str):
    response = await api_client.request(method, "/api/barbers", json={})

    assert response.status_code == 405


async def test_duplicate_create(mongo_db: AsyncDatabase):
    await svc.create_barber(mongo_db, make("amy", "Amy"))

    with pytest.raises(svc.BarberAlreadyExistsError):
        await svc.create_barber(mongo_db, make("amy", "Other"))


@pytest.mark.parametrize(
    "overrides",
    [
        {"name": ""},
        {"name": "   "},
        {"name": "x" * 61},
        {"image_url": "http://img.example/a.jpg"},
        {"image_url": "javascript:alert(1)"},
        {"image_url": "https://img.example/" + "a" * 500},
        {"extra": 1},
        {"id": "Bad Slug"},
        {"id": "a"},
        {"sort_order": 1001},
    ],
)
def test_create_validation(overrides: dict):
    base = {"id": "amy", "name": "Amy"}
    with pytest.raises(ValidationError):
        BarberCreate(**{**base, **overrides})


def test_create_strips_name():
    assert BarberCreate(id="amy", name="  Amy ").name == "Amy"


@pytest.mark.parametrize("body", [{}, {"id": "new"}, {"name": None}, {"active": None}])
def test_update_validation(body: dict):
    with pytest.raises(ValidationError):
        BarberUpdate(**body)


async def test_update_changes_only_sent_fields(mongo_db: AsyncDatabase):
    created = await svc.create_barber(mongo_db, make("amy", "Amy", 5))

    updated = await svc.update_barber(mongo_db, "amy", BarberUpdate(name="Amelia"))

    assert updated["name"] == "Amelia"
    assert updated["sort_order"] == 5
    assert updated["active"] is True
    assert updated["created_at"] == created["created_at"]
    assert updated["updated_at"] >= created["updated_at"]
    assert await svc.update_barber(mongo_db, "nobody", BarberUpdate(name="X")) is None


async def test_deactivate_hides_from_list(api_client: AsyncClient, mongo_db: AsyncDatabase):
    await svc.create_barber(mongo_db, make("amy", "Amy"))

    assert await svc.deactivate_barber(mongo_db, "amy") is True
    assert await svc.deactivate_barber(mongo_db, "nobody") is False
    assert (await api_client.get("/api/barbers")).json() == []
    assert await svc.get_barber(mongo_db, "amy") is None
    assert await svc.get_barber(mongo_db, "amy", active_only=False) is not None


async def test_ensure_indexes_idempotent(mongo_db: AsyncDatabase):
    await ensure_indexes(mongo_db)
    await ensure_indexes(mongo_db)

    names = {i["name"] async for i in await mongo_db.barbers.list_indexes()}
    assert "barbers_listing" in names


OLD_STATUSES = ["pending", "confirmed", "completed"]


async def _create_legacy_slot_index(db: AsyncDatabase) -> None:
    # What a database built before no_show existed has (and what a rolled-back release creates).
    await db.appointments.create_index(
        [("barber_id", 1), ("start", 1)],
        unique=True,
        partialFilterExpression={"status": {"$in": OLD_STATUSES}},
        name="uniq_barber_slot",
    )


def _slot_indexes(info: dict) -> dict:
    return {name: spec for name, spec in info.items() if name.startswith("uniq_barber_slot")}


async def test_slot_index_covers_every_busy_status_and_replaces_outdated_ones(
    mongo_db: AsyncDatabase,
):
    current = slot_index_name(BUSY_STATUSES)
    await mongo_db.appointments.drop_index(current)
    await _create_legacy_slot_index(mongo_db)

    await ensure_indexes(mongo_db)

    indexes = _slot_indexes(await mongo_db.appointments.index_information())
    assert list(indexes) == [current]
    assert indexes[current]["unique"] is True
    assert "no_show" in indexes[current]["partialFilterExpression"]["status"]["$in"]
    await ensure_indexes(mongo_db)  # unchanged: nothing to do


async def test_rolled_back_release_can_create_its_index_next_to_the_current_one(
    mongo_db: AsyncDatabase,
):
    await _create_legacy_slot_index(mongo_db)  # no IndexOptionsConflict

    indexes = _slot_indexes(await mongo_db.appointments.index_information())
    assert set(indexes) == {"uniq_barber_slot", slot_index_name(BUSY_STATUSES)}


async def test_concurrent_startups_tolerate_an_index_already_dropped(
    mongo_db: AsyncDatabase, monkeypatch
):
    await _create_legacy_slot_index(mongo_db)
    real_drop = AsyncCollection.drop_index

    async def drop_after_another_machine(self, name, *args, **kwargs):
        await real_drop(self, name)  # the other machine got there first...
        await real_drop(self, name)  # ...so this one finds it gone (IndexNotFound)

    monkeypatch.setattr(AsyncCollection, "drop_index", drop_after_another_machine)

    await ensure_indexes(mongo_db)

    assert list(_slot_indexes(await mongo_db.appointments.index_information())) == [
        slot_index_name(BUSY_STATUSES)
    ]


def test_cli_parser():
    args = build_parser().parse_args(
        ["barbers", "update", "amy", "--no-active", "--sort-order", "3"]
    )

    assert (args.command, args.id, args.active, args.sort_order) == ("update", "amy", False, 3)
    with pytest.raises(SystemExit):
        build_parser().parse_args(["barbers", "create", "amy"])
