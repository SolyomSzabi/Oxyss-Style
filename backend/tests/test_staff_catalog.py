"""Offers (own or admin) and the admin-only barber and service management."""

from tests.staff_support import Staff

NAME = {"ro": "Vopsit", "hu": "Festes", "en": "Color"}


def offers(who: str) -> str:
    return f"/api/staff/barbers/{who}/offers"


# --- offers -------------------------------------------------------------------------


async def test_anyone_can_list_offers(staff: Staff):
    response = await staff.client.get(offers("amy"), headers=staff.h("bob"))

    assert response.status_code == 200
    assert {o["id"]: o["price"] for o in response.json()} == {"cut": 60.0, "color": 100.0}
    assert (await staff.client.get(offers("ghost"), headers=staff.h("bob"))).status_code == 404


async def test_barber_sets_own_price_and_duration(staff: Staff):
    response = await staff.client.put(
        f"{offers('bob')}/color",
        json={"price": "75.50", "duration_minutes": 45},
        headers=staff.h("bob"),
    )

    assert response.status_code == 200
    assert response.json()["price"] == 75.5 and response.json()["duration_minutes"] == 45
    public = await staff.client.get("/api/barbers/bob/services")
    color = next(s for s in public.json() if s["id"] == "color")
    assert color["price"] == 75.5 and color["duration_minutes"] == 45

    # unset = the service default again
    again = await staff.client.put(f"{offers('bob')}/color", json={}, headers=staff.h("bob"))
    assert again.json()["price"] == 90.0 and again.json()["duration_minutes"] == 60


async def test_barber_cannot_touch_a_colleagues_offers(staff: Staff):
    put = await staff.client.put(
        f"{offers('bob')}/cut", json={"price": "1"}, headers=staff.h("amy")
    )
    delete = await staff.client.delete(f"{offers('bob')}/cut", headers=staff.h("amy"))

    assert put.status_code == 403 and delete.status_code == 403
    bob_cut = await staff.db.barber_services.find_one({"barber_id": "bob", "service_id": "cut"})
    assert bob_cut is not None and bob_cut["price_minor"] is None


async def test_admin_manages_anyones_offers(staff: Staff):
    put = await staff.client.put(
        f"{offers('bob')}/cut", json={"price": "55"}, headers=staff.h("root")
    )
    assert put.status_code == 200 and put.json()["price"] == 55.0
    assert (
        await staff.client.delete(f"{offers('bob')}/cut", headers=staff.h("root"))
    ).status_code == 204
    assert (
        await staff.client.delete(f"{offers('bob')}/cut", headers=staff.h("root"))
    ).status_code == 404


async def test_offer_validation(staff: Staff):
    auth = staff.h("amy")
    for bad in (
        {"price": "-1"},
        {"price": "10.123"},
        {"price": "20000"},
        {"duration_minutes": 7},
        {"duration_minutes": 0},
        {"x": 1},
    ):
        assert (
            await staff.client.put(f"{offers('amy')}/cut", json=bad, headers=auth)
        ).status_code == 422
    assert (
        await staff.client.put(f"{offers('amy')}/ghost", json={}, headers=auth)
    ).status_code == 404
    assert (
        await staff.client.put(f"{offers('amy')}/BAD ID", json={}, headers=auth)
    ).status_code == 422


# --- barbers (admin) ----------------------------------------------------------------


async def test_admin_lists_and_manages_barbers(staff: Staff):
    auth = staff.h("root")
    created = await staff.client.post(
        "/api/staff/barbers", json={"id": "zed", "name": "Zed", "sort_order": 5}, headers=auth
    )
    assert created.status_code == 201
    assert created.json()["active"] is True and created.json()["sort_order"] == 5

    assert (
        await staff.client.post("/api/staff/barbers", json={"id": "zed", "name": "Z"}, headers=auth)
    ).status_code == 409

    patched = await staff.client.patch(
        "/api/staff/barbers/zed", json={"active": False, "name": "Zed Z"}, headers=auth
    )
    assert patched.status_code == 200 and patched.json()["active"] is False

    listed = await staff.client.get("/api/staff/barbers", headers=auth)
    assert {b["id"] for b in listed.json()} == {"amy", "bob", "boss", "zed"}  # incl. inactive
    assert "zed" not in {b["id"] for b in (await staff.client.get("/api/barbers")).json()}
    assert (await staff.client.get("/api/staff/barbers/zed", headers=auth)).json()[
        "name"
    ] == "Zed Z"
    assert (await staff.client.get("/api/staff/barbers/ghost", headers=auth)).status_code == 404
    assert (
        await staff.client.patch("/api/staff/barbers/ghost", json={"active": True}, headers=auth)
    ).status_code == 404
    assert (
        await staff.client.patch("/api/staff/barbers/zed", json={}, headers=auth)
    ).status_code == 422
    assert (await staff.client.delete("/api/staff/barbers/zed", headers=auth)).status_code == 405


async def test_deactivating_a_barber_signs_them_out(staff: Staff):
    token = staff.h("bob")
    assert (await staff.client.get("/api/auth/me", headers=token)).status_code == 200

    await staff.client.patch(
        "/api/staff/barbers/bob", json={"active": False}, headers=staff.h("root")
    )

    assert (await staff.client.get("/api/auth/me", headers=token)).status_code == 401


# --- services (admin) ---------------------------------------------------------------


def a_service(**over: object) -> dict:
    return {
        "id": "dye",
        "name": NAME,
        "category": "women",
        "duration_minutes": 60,
        "base_price": "120",
        "after_hours_price": "200.50",
        **over,
    }


async def test_admin_lists_and_manages_services(staff: Staff):
    auth = staff.h("root")
    created = await staff.client.post("/api/staff/services", json=a_service(), headers=auth)
    assert created.status_code == 201
    out = created.json()
    assert out["base_price"] == 120.0 and out["after_hours_price"] == 200.5 and out["active"]

    assert (
        await staff.client.post("/api/staff/services", json=a_service(), headers=auth)
    ).status_code == 409

    patched = await staff.client.patch(
        "/api/staff/services/dye",
        json={"base_price": "99.99", "after_hours_price": None, "active": False},
        headers=auth,
    )
    assert patched.status_code == 200
    assert patched.json()["base_price"] == 99.99 and patched.json()["after_hours_price"] is None

    listed = await staff.client.get("/api/staff/services", headers=auth)
    assert {s["id"] for s in listed.json()} == {"cut", "color", "dye"}  # incl. inactive
    assert "dye" not in {s["id"] for s in (await staff.client.get("/api/services")).json()}
    assert (await staff.client.get("/api/staff/services/dye", headers=auth)).status_code == 200
    assert (await staff.client.get("/api/staff/services/ghost", headers=auth)).status_code == 404
    assert (
        await staff.client.patch("/api/staff/services/ghost", json={"active": True}, headers=auth)
    ).status_code == 404
    assert (await staff.client.delete("/api/staff/services/dye", headers=auth)).status_code == 405


async def test_service_validation(staff: Staff):
    auth = staff.h("root")
    for bad in (
        a_service(id="BAD ID"),
        a_service(duration_minutes=7),
        a_service(base_price="-1"),
        a_service(category="pets"),
        a_service(name={"ro": "x"}),
        a_service(extra=1),
    ):
        assert (
            await staff.client.post("/api/staff/services", json=bad, headers=auth)
        ).status_code == 422
    assert (
        await staff.client.patch("/api/staff/services/cut", json={"name": None}, headers=auth)
    ).status_code == 422


async def test_admin_cannot_deactivate_their_own_barber(staff: Staff):
    auth = staff.h("root")

    own = await staff.client.patch("/api/staff/barbers/boss", json={"active": False}, headers=auth)

    assert own.status_code == 409 and "own barber" in own.json()["detail"]
    assert (await staff.db.barbers.find_one({"_id": "boss"}))["active"] is True
    # other edits of their own barber, and deactivating a colleague, are fine
    for path, body in (
        ("boss", {"name": "B"}),
        ("boss", {"active": True}),
        ("bob", {"active": False}),
    ):
        response = await staff.client.patch(f"/api/staff/barbers/{path}", json=body, headers=auth)
        assert response.status_code == 200
