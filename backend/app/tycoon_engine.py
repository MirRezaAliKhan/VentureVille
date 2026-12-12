from __future__ import annotations

import copy
import random
from typing import Any

from . import benchmarks, strategies

STARTING_CASH = 25_000.0
TOTAL_WEEKS = 12
HELPER_WAGE = 1_400.0
AMBASSADOR_FEE = 1_200.0
LICENSE_FEE = 1_000.0
INSURANCE_FEE = 900.0
INSPECTION_FINE = 2_500.0
REPAIR_COST = 1_200.0
STANDING_ORDER_MARKUP = 1.08
MAX_HELPERS = 3

ARCHETYPES: dict[str, dict[str, Any]] = {
    "chai_cart": {
        "id": "chai_cart",
        "name": "Chai & Snacks Cart",
        "unit": "cup",
        "units": "cups",
        "unit_cost": 18.0,
        "reference_price": 40.0,
        "base_conversion": 0.065,
        "perishable": True,
        "spoil_rate": 0.20,
        "license_required": True,
        "stock_batch": 60,
        "bulk_batch": 240,
        "capacity": {"secondhand": 40, "basic": 45, "pro": 80},
        "helper_capacity": 30,
        "equipment_price": {"secondhand": 3_200.0, "basic": 6_000.0, "pro": 14_000.0},
        "equipment_name": {
            "secondhand": "Second-hand cart & stove",
            "basic": "New cart, stove & flasks",
            "pro": "Steel kiosk with 2 burners & fridge",
        },
        "pitch": "Cheap per sale, high volume. Milk and snacks go stale within days, so buy close to what you sell.",
    },
    "merch_studio": {
        "id": "merch_studio",
        "name": "Custom Merch Studio",
        "unit": "tee",
        "units": "tees",
        "unit_cost": 210.0,
        "reference_price": 499.0,
        "base_conversion": 0.0065,
        "perishable": False,
        "spoil_rate": 0.0,
        "license_required": False,
        "stock_batch": 30,
        "bulk_batch": 120,
        "capacity": {"secondhand": 10, "basic": 12, "pro": 22},
        "helper_capacity": 8,
        "equipment_price": {"secondhand": 2_500.0, "basic": 4_500.0, "pro": 11_000.0},
        "equipment_name": {
            "secondhand": "Used display rack & folding table",
            "basic": "New rack, mannequin & card reader",
            "pro": "Heat press, rack & trial booth",
        },
        "pitch": "Big margin on every tee, slow turnover. Unsold stock locks your cash up for weeks.",
    },
    "phone_kiosk": {
        "id": "phone_kiosk",
        "name": "Phone Accessories Kiosk",
        "unit": "item",
        "units": "items",
        "unit_cost": 110.0,
        "reference_price": 249.0,
        "base_conversion": 0.0095,
        "perishable": False,
        "spoil_rate": 0.0,
        "license_required": False,
        "stock_batch": 40,
        "bulk_batch": 160,
        "capacity": {"secondhand": 12, "basic": 15, "pro": 28},
        "helper_capacity": 10,
        "equipment_price": {"secondhand": 2_800.0, "basic": 5_000.0, "pro": 12_000.0},
        "equipment_name": {
            "secondhand": "Used glass counter",
            "basic": "New counter, tester & lighting",
            "pro": "Counter, screen-guard cutter & tester bench",
        },
        "pitch": "Steady demand for cables, cases and chargers. Customers come back if the stuff doesn't break.",
    },
}

EQUIPMENT_QUALITY = {"secondhand": 45.0, "basic": 56.0, "pro": 70.0}
EQUIPMENT_RANK = {"secondhand": 1, "basic": 2, "pro": 3}

SPOTS: dict[str, dict[str, Any]] = {
    "hostel": {
        "name": "Hostel Block C corner",
        "footfall": 230,
        "rent": 600.0,
        "crowd": "Quiet. Mostly the same faces every evening.",
        "competition": 1.0,
        "inspection_risk": 0.05,
    },
    "canteen": {
        "name": "Outside the main canteen",
        "footfall": 430,
        "rent": 1_500.0,
        "crowd": "Steady lunch rush and an evening crowd.",
        "competition": 0.95,
        "inspection_risk": 0.15,
    },
    "gate": {
        "name": "Main gate food street",
        "footfall": 720,
        "rent": 3_400.0,
        "crowd": "Packed all day, but five other stalls want the same people.",
        "competition": 0.82,
        "inspection_risk": 0.30,
    },
}

CALENDAR: list[tuple[str, float]] = [
    ("Orientation week", 1.15),
    ("Classes settle in", 1.0),
    ("Assignment season", 0.95),
    ("Mid-semester exams", 0.70),
    ("Post-exam unwind", 1.10),
    ("Cultural fest", 1.45),
    ("Back to routine", 1.0),
    ("Placement drives", 0.90),
    ("Sports week", 1.15),
    ("Project submissions", 0.85),
    ("End-semester exams", 0.65),
    ("Farewell week", 1.20),
]

WEEKDAYS: list[tuple[str, float]] = [
    ("Mon", 1.0),
    ("Tue", 1.0),
    ("Wed", 1.05),
    ("Thu", 1.0),
    ("Fri", 1.15),
    ("Sat", 0.80),
    ("Sun", 0.65),
]
AVG_WEEKDAY = sum(m for _, m in WEEKDAYS) / len(WEEKDAYS)

LOAN_RATE = benchmarks.loan_annual_rate()
LOANS = {
    loan_id: {
        "amount": amount,
        "weekly": round(benchmarks.instalment(amount, LOAN_RATE["annual_pct"], 11, 52)),
        "weeks": 11,
        "annual_pct": LOAN_RATE["annual_pct"],
    }
    for loan_id, amount in (("loan_small", 10_000.0), ("loan_large", 25_000.0))
}

PLACES: list[dict[str, str]] = [
    {"id": "wholesale", "name": "Supplier", "blurb": "Buy the stock you sell. Bigger batches are cheaper per unit, but unsold stock is money lost."},
    {"id": "equipment", "name": "Equipment Store", "blurb": "Carts, counters and racks. Equipment decides how many customers you can serve a day."},
    {"id": "estates", "name": "Rent a Spot", "blurb": "Where you sell decides how many people walk past. Busier spots cost more rent every week."},
    {"id": "media", "name": "Advertising", "blurb": "Posters, social posts and fest stalls. Ads bring people in; they only pay off if you can serve them."},
    {"id": "jobs", "name": "Hire Staff", "blurb": "Helpers serve more customers in the rush, but their pay is a bill every week."},
    {"id": "office", "name": "Licence Office", "blurb": "Licences and insurance. Small fees now that stop big fines and repair bills later."},
    {"id": "bank", "name": "Bank", "blurb": "Borrow money now and pay back more every week after. Only borrow for something that earns it back."},
    {"id": "cafe", "name": "Market Research", "blurb": "Pay a little to learn what customers will pay and which spot is busiest, before you spend big."},
]

MILESTONES: list[tuple[str, str, str]] = [
    ("first_sale", "First sale", "Sell your first unit."),
    ("first_profit", "In the green", "Finish a week with an operating profit."),
    ("payback", "Setup paid back", "Earn back what you spent on equipment and lease fees."),
    ("streak3", "Three good weeks", "Three profitable weeks in a row."),
    ("net40", "Net worth ₹40,000", "Grow your net worth to ₹40,000."),
    ("debt_free", "Debt free", "Take a loan and clear it before the semester ends."),
    ("clean_books", "No wasted spend", "Finish the semester without buying anything flagged as wasteful."),
]

VERDICT_RANK = {"sound": 0, "caution": 1, "wasteful": 2}


def _money(v: float) -> float:
    return round(float(v), 2)


def _clamp(v: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, v))


def _arch(st: dict[str, Any]) -> dict[str, Any]:
    return ARCHETYPES[st["archetype"]]


def _calendar(week: int) -> tuple[str, float]:
    return CALENDAR[(week - 1) % len(CALENDAR)]


def new_game(archetype: str, startup_name: str, seed: int) -> dict[str, Any]:
    arch = ARCHETYPES[archetype]
    return {
        "archetype": archetype,
        "startup_name": startup_name.strip() or arch["name"],
        "seed": seed,
        "week": 1,
        "status": "active",
        "cash": STARTING_CASH,
        "price": arch["reference_price"],
        "stock": 0,
        "inventory_value": 0.0,
        "quality": 50.0,
        "reputation": 50.0,
        "awareness": 5.0,
        "spot": None,
        "equipment": None,
        "equipment_value": 0.0,
        "decor": False,
        "helpers": 0,
        "ambassador": False,
        "license": False,
        "insurance": False,
        "par_level": 0,
        "loan": {"balance": 0.0, "weekly_payment": 0.0, "weeks_left": 0, "principal_weekly": 0.0},
        "took_loan": False,
        "research": {"survey": None, "footfall": False},
        "boosts_this_week": 0,
        "week_expenses": 0.0,
        "profit_streak": 0,
        "ledger": [],
        "reports": [],
        "milestones": {mid: None for mid, _, _ in MILESTONES},
        "totals": {
            "revenue": 0.0,
            "operating_profit": 0.0,
            "units_sold": 0,
            "spoilage": 0.0,
            "storm_loss": 0.0,
            "fines": 0.0,
            "repairs": 0.0,
            "missed_revenue": 0.0,
            "wasteful_spend": 0.0,
            "wasteful_count": 0,
            "risky_count": 0,
            "smart_skips": 0,
            "setup_spend": 0.0,
            "interest": 0.0,
            "total_outflow": 0.0,
        },
        "final_report": None,
    }


def capacity(st: dict[str, Any]) -> int:
    arch = _arch(st)
    if not st["equipment"]:
        return 0
    return int(arch["capacity"][st["equipment"]] + st["helpers"] * arch["helper_capacity"])


def weekly_bills(st: dict[str, Any]) -> float:
    bills = 0.0
    if st["spot"]:
        bills += SPOTS[st["spot"]]["rent"]
    bills += st["helpers"] * HELPER_WAGE
    if st["ambassador"]:
        bills += AMBASSADOR_FEE
    if st["loan"]["weeks_left"] > 0:
        bills += st["loan"]["weekly_payment"]
    return _money(bills)


def net_worth(st: dict[str, Any]) -> float:
    return _money(st["cash"] + st["inventory_value"] + st["equipment_value"] - st["loan"]["balance"])


def _conversion(st: dict[str, Any], price: float, spot_id: str) -> float:
    arch = _arch(st)
    price_factor = _clamp((arch["reference_price"] / max(1.0, price)) ** 1.6, 0.08, 2.4)
    quality_factor = 0.7 + st["quality"] / 100.0 * 0.6
    rep_factor = 0.75 + st["reputation"] / 200.0
    awareness_factor = 1.0 + st["awareness"] / 120.0
    return arch["base_conversion"] * price_factor * quality_factor * rep_factor * awareness_factor * SPOTS[spot_id]["competition"]


def expected_daily_demand(
    st: dict[str, Any],
    price: float | None = None,
    spot_id: str | None = None,
    week: int | None = None,
) -> float:
    spot_id = spot_id or st["spot"]
    if not spot_id:
        return 0.0
    _, cal = _calendar(week or st["week"])
    return SPOTS[spot_id]["footfall"] * cal * AVG_WEEKDAY * _conversion(st, price or st["price"], spot_id)


def _avg_unit_cost(st: dict[str, Any]) -> float:
    if st["stock"] > 0:
        return st["inventory_value"] / st["stock"]
    return _arch(st)["unit_cost"]


def _add_ledger(
    st: dict[str, Any],
    place: str,
    label: str,
    amount: float,
    verdict: str | None = None,
    kind: str = "spend",
) -> dict[str, Any]:
    entry = {
        "id": len(st["ledger"]) + 1,
        "week": st["week"],
        "place": place,
        "label": label,
        "amount": _money(amount),
        "verdict": verdict,
        "kind": kind,
        "balance_after": _money(st["cash"]),
    }
    st["ledger"].append(entry)
    if amount < 0:
        st["totals"]["total_outflow"] = _money(st["totals"]["total_outflow"] - amount)
    return entry


# ---------------------------------------------------------------------------
# Catalog
# ---------------------------------------------------------------------------

def _item(
    item_id: str,
    place: str,
    name: str,
    price: float,
    effect: str,
    *,
    kind: str,
    recurring: float = 0.0,
    note: str = "",
    available: bool = True,
    reason: str = "",
    owned: bool = False,
) -> dict[str, Any]:
    return {
        "id": item_id,
        "place": place,
        "name": name,
        "price": _money(price),
        "recurring_weekly": _money(recurring),
        "effect": effect,
        "note": note,
        "kind": kind,
        "available": available,
        "unavailable_reason": reason,
        "owned": owned,
    }


def build_items(st: dict[str, Any]) -> list[dict[str, Any]]:
    arch = _arch(st)
    uc = arch["unit_cost"]
    units = arch["units"]
    items: list[dict[str, Any]] = []

    b, bb = arch["stock_batch"], arch["bulk_batch"]
    items += [
        _item("stock_small", "wholesale", f"Small batch · {b} {units}", b * uc,
              f"+{b} {units} at ₹{uc:,.0f} each", kind="stock"),
        _item("stock_bulk", "wholesale", f"Bulk deal · {bb} {units}", bb * uc * 0.85,
              f"+{bb} {units} at ₹{uc * 0.85:,.1f} each (15% off)", kind="stock",
              note="Cheaper per unit, but only if you can actually sell it all."
              + (" These go stale." if arch["perishable"] else "")),
        _item("stock_premium", "wholesale", f"Premium batch · {b} {units}", b * uc * 1.35,
              f"+{b} {units}, product quality +4", kind="stock",
              note="Better inputs. Customers notice, slowly."),
    ]

    for tier in ("secondhand", "basic", "pro"):
        cap = arch["capacity"][tier]
        owned = st["equipment"] == tier
        items.append(
            _item(
                f"equip_{tier}", "equipment", arch["equipment_name"][tier], arch["equipment_price"][tier],
                f"Serves up to {cap} {units}/day · quality {EQUIPMENT_QUALITY[tier]:.0f}",
                kind="equipment",
                note="Breaks down now and then. Repairs cost ₹1,200 unless insured." if tier == "secondhand" else "",
                available=not owned,
                reason="You already use this." if owned else "",
                owned=owned,
            )
        )
    items.append(
        _item("decor", "equipment", "Neon sign & stall decor", 4_500.0, "Reputation +4, one time",
              kind="decor", available=not st["decor"], reason="Already installed." if st["decor"] else "",
              owned=st["decor"]))

    for spot_id, spot in SPOTS.items():
        owned = st["spot"] == spot_id
        crowd = spot["crowd"]
        if st["research"]["footfall"]:
            crowd += f" About {spot['footfall']} people pass by daily."
        items.append(
            _item(
                f"spot_{spot_id}", "estates", spot["name"], spot["rent"],
                f"Rent ₹{spot['rent']:,.0f}/week. {crowd}",
                kind="spot", recurring=spot["rent"],
                note="You pay the first week's rent today as a lease fee.",
                available=not owned, reason="This is your current spot." if owned else "", owned=owned,
            )
        )

    boosts = st["boosts_this_week"]
    items += [
        _item("posters", "media", "50 posters around campus", 400.0, "Awareness +8", kind="marketing"),
        _item("insta_boost", "media", "Instagram story boost", 1_500.0,
              f"Awareness +{20 / (1 + 0.6 * boosts):.0f}" + (" (less each time this week)" if boosts else ""),
              kind="marketing"),
        _item("ambassador_hire", "media", "Campus ambassador", 0.0, "Awareness +10 every week",
              kind="ambassador", recurring=AMBASSADOR_FEE,
              available=not st["ambassador"], reason="Already on your team." if st["ambassador"] else "",
              owned=st["ambassador"]),
        _item("fest_stall", "media", "Sponsored stall at the fest", 6_000.0, "Awareness +35, reputation +3",
              kind="marketing", note="Worth it only around fest week (week 6)."),
        _item("influencer", "media", "Shout-out from a campus influencer", 9_000.0, "Awareness +30",
              kind="marketing", note="Fades fast."),
    ]
    if st["ambassador"]:
        items.append(_item("ambassador_cancel", "media", "Let the ambassador go", 0.0,
                           f"Saves ₹{AMBASSADOR_FEE:,.0f}/week", kind="cancel"))

    items.append(
        _item("helper_hire", "jobs", "Part-time helper", 0.0,
              f"+{arch['helper_capacity']} {units}/day capacity", kind="helper", recurring=HELPER_WAGE,
              available=st["helpers"] < MAX_HELPERS,
              reason="Your stall can't fit more people." if st["helpers"] >= MAX_HELPERS else ""))
    if st["helpers"] > 0:
        items.append(_item("helper_release", "jobs", "Release one helper", 0.0,
                           f"Saves ₹{HELPER_WAGE:,.0f}/week", kind="cancel"))

    licence_name = "FSSAI food licence" if arch["license_required"] else "Trade permit"
    items += [
        _item("license", "office", licence_name, LICENSE_FEE, "No inspection fines for the rest of the semester",
              kind="license", available=not st["license"], reason="Already licensed." if st["license"] else "",
              owned=st["license"]),
        _item("insurance", "office", "Stall insurance", INSURANCE_FEE, "Covers breakdowns and storm damage",
              kind="insurance", available=not st["insurance"], reason="Already insured." if st["insurance"] else "",
              owned=st["insurance"]),
    ]

    loan_active = st["loan"]["weeks_left"] > 0
    for loan_id, label in (("loan_small", "Small business loan"), ("loan_large", "Large business loan")):
        ln = LOANS[loan_id]
        items.append(
            _item(loan_id, "bank", f"{label} · ₹{ln['amount']:,.0f}", -ln["amount"],
                  f"Repay ₹{ln['weekly']:,.0f}/week for {ln['weeks']} weeks (₹{ln['weekly'] * ln['weeks']:,.0f} total, "
                  f"{ln['annual_pct']:.1f}% a year)",
                  kind="loan", recurring=ln["weekly"],
                  available=not loan_active, reason="Clear your current loan first." if loan_active else ""))
    if loan_active:
        items.append(_item("loan_prepay", "bank", "Repay the loan in full", st["loan"]["balance"],
                           "No more weekly instalments", kind="prepay",
                           available=st["cash"] >= st["loan"]["balance"],
                           reason="Not enough cash yet." if st["cash"] < st["loan"]["balance"] else ""))

    items += [
        _item("survey", "cafe", "Customer survey (40 students)", 300.0,
              "Shows how many people buy at different prices at your spot", kind="research"),
        _item("footfall_count", "cafe", "Footfall count at all three spots", 200.0,
              "Shows how many people walk past each spot", kind="research",
              available=not st["research"]["footfall"],
              reason="You already have these numbers." if st["research"]["footfall"] else ""),
    ]
    return items


def _find_item(st: dict[str, Any], item_id: str) -> dict[str, Any]:
    for it in build_items(st):
        if it["id"] == item_id:
            return it
    raise ValueError("That item isn't sold here.")


# ---------------------------------------------------------------------------
# Spend check
# ---------------------------------------------------------------------------

def assess(st: dict[str, Any], item_id: str) -> dict[str, Any]:
    arch = _arch(st)
    item = _find_item(st, item_id)
    price = item["price"]
    reasons: list[tuple[str, str]] = []

    def flag(level: str, text: str) -> None:
        reasons.append((level, text))

    blocked = False
    if not item["available"]:
        blocked = True
        flag("wasteful", item["unavailable_reason"] or "Not available right now.")
    elif price > 0 and price > st["cash"]:
        blocked = True
        flag("wasteful", f"You have ₹{st['cash']:,.0f}. This costs ₹{price:,.0f}.")

    cash_after = st["cash"] - price
    bills_after = weekly_bills(st) + item["recurring_weekly"]
    if item["kind"] == "cancel":
        bills_after = weekly_bills(st) - (AMBASSADOR_FEE if item_id == "ambassador_cancel" else HELPER_WAGE)
    if item["kind"] == "prepay":
        bills_after = weekly_bills(st) - st["loan"]["weekly_payment"]
    if item_id.startswith("spot_") and st["spot"]:
        bills_after -= SPOTS[st["spot"]]["rent"]

    has_setup = bool(st["spot"] and st["equipment"])
    daily = expected_daily_demand(st)
    weeks_left = TOTAL_WEEKS - st["week"] + 1
    kind = item["kind"]

    if not blocked:
        if price > 0 and bills_after > 0 and cash_after < bills_after:
            flag("caution", f"Leaves ₹{cash_after:,.0f}, less than one week of bills (₹{bills_after:,.0f}).")
        elif price > 0 and cash_after < STARTING_CASH * 0.12:
            flag("caution", f"Leaves only ₹{cash_after:,.0f} in the bank for surprises.")

        if kind == "stock":
            units_in = arch["bulk_batch"] if item_id == "stock_bulk" else arch["stock_batch"]
            total = st["stock"] + units_in
            if not st["spot"]:
                flag("caution", "You don't have a spot yet, so you can't tell how much will sell.")
            elif daily > 0:
                days_cover = total / daily
                if arch["perishable"] and days_cover > 3:
                    rough_loss = max(0.0, (total - daily * 2.5)) * arch["spoil_rate"] * 2 * _avg_unit_cost(st)
                    flag("wasteful", f"That's about {days_cover:.0f} days of {arch['units']}. They go stale: "
                         f"expect roughly ₹{rough_loss:,.0f} to end up in the bin. A standing order is safer.")
                elif not arch["perishable"] and days_cover > 28:
                    flag("caution", f"About {days_cover / 7:.0f} weeks of stock. That cash sits on a shelf "
                         "instead of paying bills.")
                elif days_cover > weeks_left * 7:
                    flag("wasteful", "More than you can sell before the semester ends.")
            if item_id == "stock_premium" and st["quality"] >= 85:
                flag("caution", "Quality is already high. Extra premium inputs add little now.")

        elif kind == "equipment":
            tier = item_id.removeprefix("equip_")
            if st["equipment"] and EQUIPMENT_RANK[tier] < EQUIPMENT_RANK[st["equipment"]]:
                flag("wasteful", "That's a downgrade from what you have.")
            if tier == "pro" and st["totals"]["units_sold"] == 0:
                flag("caution", "You haven't sold anything yet. Prove people want it before buying the "
                     "expensive setup.")
            if tier == "pro" and has_setup and st["reports"] and st["reports"][-1]["missed_capacity"] == 0:
                flag("caution", "Last week you never hit your capacity limit. A bigger setup won't sell more.")
            if tier == "secondhand" and not st["insurance"]:
                flag("caution", "Second-hand gear breaks. Without insurance each repair is ₹1,200.")

        elif kind == "decor":
            if st["totals"]["units_sold"] == 0:
                flag("wasteful", "Decor doesn't fix an empty stall. Spend this on stock or a better spot first.")
            elif st["profit_streak"] < 2:
                flag("caution", "Nice to have. Wait until you have a couple of profitable weeks.")

        elif kind == "spot":
            spot_id = item_id.removeprefix("spot_")
            rent = SPOTS[spot_id]["rent"]
            if st["spot"]:
                flag("caution", "Switching spots means another lease fee, and regulars may not follow you.")
            est = expected_daily_demand(st, spot_id=spot_id) * 7
            contribution = (st["price"] - arch["unit_cost"]) * min(est, (capacity(st) or arch["capacity"]["basic"]) * 7)
            if contribution < rent:
                flag("wasteful", f"At ₹{st['price']:,.0f} a sale, a normal week here probably won't cover "
                     f"₹{rent:,.0f} rent.")
            elif rent > contribution * 0.6:
                flag("caution", "Rent would take most of what you make here.")
            if spot_id == "gate" and arch["license_required"] and not st["license"]:
                flag("caution", "Inspectors visit the main gate often. Get a licence first.")

        elif kind in {"marketing", "ambassador"}:
            if not has_setup or (st["stock"] == 0 and st["par_level"] == 0):
                flag("wasteful", "Nothing to sell yet. People will hear about you and find an empty stall.")
            if st["awareness"] >= 75 and kind == "marketing":
                flag("caution", "Most of campus already knows you. Each extra rupee brings fewer new people.")
            if item_id == "insta_boost" and st["boosts_this_week"] >= 1:
                flag("caution", "You already boosted this week. Same audience, smaller effect.")
            if item_id == "fest_stall" and st["week"] not in (5, 6):
                flag("wasteful", f"The fest is in week 6. It's week {st['week']}, so the crowd won't be there.")
            if item_id == "influencer":
                if st["cash"] < 20_000:
                    flag("wasteful", "₹9,000 is a large share of your cash for a boost that fades in two weeks.")
                else:
                    flag("caution", "Big one-off cost. Posters and an ambassador do similar work for less.")
            if kind == "ambassador" and has_setup and daily > 0:
                extra = daily * 7 * 0.08 * (st["price"] - arch["unit_cost"])
                if extra < AMBASSADOR_FEE * 0.7:
                    flag("caution", "At your current sales the ambassador probably costs more than they bring in.")

        elif kind == "helper":
            last = st["reports"][-1] if st["reports"] else None
            if not st["equipment"]:
                flag("wasteful", "No equipment yet, so there's nothing for a helper to do.")
            elif last is None:
                flag("caution", "Run a week first and see if you actually turn people away.")
            elif last["missed_capacity"] == 0:
                flag("wasteful", "Last week you never ran out of hands. A helper would be paid to stand around.")
            else:
                gain = min(last["missed_capacity"], arch["helper_capacity"] * 7) * (st["price"] - arch["unit_cost"])
                if gain < HELPER_WAGE:
                    flag("caution", f"You'd catch about ₹{gain:,.0f} of extra margin a week vs ₹{HELPER_WAGE:,.0f} wages.")

        elif kind == "license":
            if not arch["license_required"] and st["spot"] != "gate":
                flag("caution", "Inspections are rare for your kind of stall unless you're at the main gate.")

        elif kind == "insurance":
            if st["equipment"] not in ("secondhand", "pro") and st["stock"] < arch["stock_batch"]:
                flag("caution", "Low risk right now. Most useful with second-hand gear or a lot of stock.")

        elif kind == "loan":
            ln = LOANS[item_id]
            interest = ln["weekly"] * ln["weeks"] - ln["amount"]
            if st["cash"] > bills_after * 4 + 8_000:
                flag("wasteful", f"You already have ₹{st['cash']:,.0f}. Borrowing idle cash costs you "
                     f"₹{interest:,.0f} in interest.")
            else:
                flag("caution", f"Costs ₹{interest:,.0f} in interest and adds ₹{ln['weekly']:,.0f} to every week's bills.")
            flag("caution", f"Priced at {ln['annual_pct']:.1f}% a year: India's bank lending rate plus a premium "
                 "because a student has no collateral. Real banks usually ask for it.")
            if ln["weeks"] > weeks_left:
                flag("caution", "Instalments run past the end of the semester and count against your net worth.")

        elif kind == "research":
            if item_id == "survey" and not st["spot"]:
                flag("caution", "Pick a spot first so the survey asks the right crowd.")

        elif kind == "cancel" and item_id == "helper_release":
            last = st["reports"][-1] if st["reports"] else None
            if last and last["missed_capacity"] > 0:
                flag("caution", "You were already turning people away. Fewer hands means more lost sales.")

    if reasons:
        verdict = max((lvl for lvl, _ in reasons), key=lambda v: VERDICT_RANK[v])
    else:
        verdict = "sound"
        reasons.append(("sound", _sound_reason(st, item)))

    headline = {
        "sound": "Good call",
        "caution": "Think twice",
        "wasteful": "Likely a waste",
    }[verdict]
    if blocked:
        headline = "Can't buy this"

    runway = None
    if bills_after > 0:
        runway = _money(max(0.0, cash_after) / bills_after)

    return {
        "item": item,
        "verdict": verdict,
        "headline": headline,
        "blocked": blocked,
        "reasons": [{"level": lvl, "text": text} for lvl, text in reasons],
        "cash_before": _money(st["cash"]),
        "cash_after": _money(cash_after),
        "weekly_bills_after": _money(bills_after),
        "runway_weeks_after": runway,
    }


def _sound_reason(st: dict[str, Any], item: dict[str, Any]) -> str:
    kind = item["kind"]
    if kind == "stock":
        return "Reasonable amount for the sales you can expect."
    if kind == "equipment":
        return "You need this to open, and the price fits your budget."
    if kind == "spot":
        return "Rent looks covered by what you can sell here."
    if kind == "license":
        return "Cheap protection against a ₹2,500 fine."
    if kind == "insurance":
        return "Small cost against breakdowns and storm damage."
    if kind == "research":
        return "Cheap way to stop guessing."
    if kind == "helper":
        return "You've been turning customers away. Extra hands should pay for themselves."
    if kind == "cancel":
        return "Cuts a weekly bill."
    if kind == "prepay":
        return "Clears the debt and frees up your weekly cash."
    return "Fits your budget and your stage."


# ---------------------------------------------------------------------------
# Actions
# ---------------------------------------------------------------------------

def buy(st_in: dict[str, Any], item_id: str) -> tuple[dict[str, Any], dict[str, Any]]:
    if st_in["status"] != "active":
        raise ValueError("The semester is over. Start a new game to keep playing.")
    check = assess(st_in, item_id)
    if check["blocked"]:
        raise ValueError(check["reasons"][0]["text"])

    st = copy.deepcopy(st_in)
    arch = _arch(st)
    item = check["item"]
    price = item["price"]
    place = next(p["name"] for p in PLACES if p["id"] == item["place"])
    verdict = check["verdict"]
    kind = item["kind"]

    st["cash"] = _money(st["cash"] - price)

    if kind == "stock":
        units_in = arch["bulk_batch"] if item_id == "stock_bulk" else arch["stock_batch"]
        st["stock"] += units_in
        st["inventory_value"] = _money(st["inventory_value"] + price)
        if item_id == "stock_premium":
            st["quality"] = _clamp(st["quality"] + 4.0, 10.0, 95.0)
    elif kind == "equipment":
        tier = item_id.removeprefix("equip_")
        trade_in = st["equipment_value"] * 0.8
        if st["equipment"] and trade_in > 0:
            st["cash"] = _money(st["cash"] + trade_in)
        st["equipment"] = tier
        st["equipment_value"] = _money(price * 0.5)
        st["quality"] = max(st["quality"], EQUIPMENT_QUALITY[tier])
        st["totals"]["setup_spend"] = _money(st["totals"]["setup_spend"] + price - trade_in)
    elif kind == "decor":
        st["decor"] = True
        st["reputation"] = _clamp(st["reputation"] + 4.0, 10.0, 100.0)
        st["week_expenses"] += price
    elif kind == "spot":
        st["spot"] = item_id.removeprefix("spot_")
        st["week_expenses"] += price
        st["totals"]["setup_spend"] = _money(st["totals"]["setup_spend"] + price)
    elif kind == "marketing":
        gain = {"posters": 8.0, "fest_stall": 35.0, "influencer": 30.0}.get(item_id, 0.0)
        if item_id == "insta_boost":
            gain = 20.0 / (1 + 0.6 * st["boosts_this_week"])
            st["boosts_this_week"] += 1
        if item_id == "fest_stall":
            st["reputation"] = _clamp(st["reputation"] + 3.0, 10.0, 100.0)
        st["awareness"] = _clamp(st["awareness"] + gain, 0.0, 100.0)
        st["week_expenses"] += price
    elif kind == "ambassador":
        st["ambassador"] = True
    elif item_id == "ambassador_cancel":
        st["ambassador"] = False
    elif kind == "helper":
        st["helpers"] += 1
    elif item_id == "helper_release":
        st["helpers"] = max(0, st["helpers"] - 1)
    elif kind == "license":
        st["license"] = True
        st["week_expenses"] += price
    elif kind == "insurance":
        st["insurance"] = True
        st["week_expenses"] += price
    elif kind == "loan":
        ln = LOANS[item_id]
        st["loan"] = {
            "balance": _money(ln["weekly"] * ln["weeks"]),
            "weekly_payment": ln["weekly"],
            "weeks_left": ln["weeks"],
            "principal_weekly": _money(ln["amount"] / ln["weeks"]),
        }
        st["took_loan"] = True
    elif kind == "prepay":
        st["loan"] = {"balance": 0.0, "weekly_payment": 0.0, "weeks_left": 0, "principal_weekly": 0.0}
        if st["took_loan"] and st["milestones"]["debt_free"] is None:
            st["milestones"]["debt_free"] = st["week"]
    elif kind == "research":
        st["week_expenses"] += price
        if item_id == "footfall_count":
            st["research"]["footfall"] = True
        else:
            st["research"]["survey"] = _run_survey(st)

    if price > 0:
        if verdict == "wasteful":
            st["totals"]["wasteful_spend"] = _money(st["totals"]["wasteful_spend"] + price)
            st["totals"]["wasteful_count"] += 1
        elif verdict == "caution":
            st["totals"]["risky_count"] += 1

    label = item["name"]
    if item["recurring_weekly"] and kind in {"ambassador", "helper"}:
        label += f" (₹{item['recurring_weekly']:,.0f}/week from now)"
    entry = _add_ledger(st, place, label, -price, verdict if price > 0 or kind in {"ambassador", "helper"} else None,
                        kind="loan" if kind == "loan" else "spend")
    if kind == "equipment" and st_in["equipment"] and st_in["equipment_value"] > 0:
        _add_ledger(st, place, "Trade-in for your old equipment", st_in["equipment_value"] * 0.8, kind="income")
    st["last_decision"] = strategies.judge_purchase(check)
    return st, {"assessment": check, "ledger_entry": entry}


def skip(st_in: dict[str, Any], item_id: str) -> dict[str, Any]:
    check = assess(st_in, item_id)
    st = copy.deepcopy(st_in)
    if not check["blocked"] and check["verdict"] != "sound":
        st["totals"]["smart_skips"] += 1
    if not check["blocked"]:
        st["last_decision"] = strategies.judge_skip(check)
    return st


def update_settings(st_in: dict[str, Any], price: float | None, par_level: int | None) -> dict[str, Any]:
    st = copy.deepcopy(st_in)
    if price is not None:
        st["price"] = _money(price)
    if par_level is not None:
        st["par_level"] = int(par_level)
    return st


def _run_survey(st: dict[str, Any]) -> dict[str, Any]:
    arch = _arch(st)
    spot = st["spot"] or "canteen"
    ref = arch["reference_price"]
    cap = capacity(st) or arch["capacity"]["basic"]
    points = []
    best_price, best_profit = ref, -1.0
    for mult in (0.7, 0.8, 0.9, 1.0, 1.1, 1.2, 1.3, 1.45, 1.6):
        p = round(ref * mult)
        d = expected_daily_demand(st, price=p, spot_id=spot)
        sold = min(d, cap)
        profit = sold * (p - arch["unit_cost"])
        if profit > best_profit:
            best_price, best_profit = p, profit
        if mult in (0.8, 1.0, 1.2, 1.45):
            points.append({"price": p, "buyers_per_day": round(d, 1)})
    return {
        "spot": SPOTS[spot]["name"],
        "week": st["week"],
        "points": points,
        "best_price": best_price,
        "best_daily_margin": _money(best_profit),
    }


# ---------------------------------------------------------------------------
# Running a week
# ---------------------------------------------------------------------------

def advance_week(st_in: dict[str, Any]) -> tuple[dict[str, Any], dict[str, Any]]:
    if st_in["status"] != "active":
        raise ValueError("The semester is over. Start a new game to keep playing.")

    st = copy.deepcopy(st_in)
    arch = _arch(st)
    week = st["week"]
    rng = random.Random(st["seed"] * 7919 + week * 104729)
    cal_label, cal_mult = _calendar(week)
    cap = capacity(st)
    open_for_business = bool(st["spot"] and st["equipment"])
    events: list[dict[str, str]] = []
    notes: list[dict[str, str]] = []

    breakdown_day = None
    repair_cost = 0.0
    if st["equipment"] == "secondhand" and rng.random() < 0.30:
        breakdown_day = rng.randrange(7)
        repair_cost = 0.0 if st["insurance"] else REPAIR_COST
        events.append({
            "tone": "bad",
            "text": f"Your equipment broke down on {WEEKDAYS[breakdown_day][0]}. Closed for the day"
            + (". Insurance paid for the repair." if st["insurance"] else f", ₹{REPAIR_COST:,.0f} repair bill."),
        })

    storm_loss = 0.0
    if rng.random() < 0.07 and st["stock"] > 0:
        if st["insurance"]:
            events.append({"tone": "neutral", "text": "A storm soaked part of your stock. Insurance covered it."})
        else:
            lost = int(round(st["stock"] * 0.2))
            storm_loss = lost * _avg_unit_cost(st)
            st["stock"] -= lost
            st["inventory_value"] = _money(max(0.0, st["inventory_value"] - storm_loss))
            events.append({"tone": "bad", "text": f"A storm ruined {lost} {arch['units']} (₹{storm_loss:,.0f})."})

    if open_for_business and rng.random() < 0.06:
        st["awareness"] = _clamp(st["awareness"] + 15.0, 0.0, 100.0)
        events.append({"tone": "good", "text": "The campus meme page posted about your stall. Awareness +15."})

    fine = 0.0
    if open_for_business and not st["license"]:
        risk = SPOTS[st["spot"]]["inspection_risk"] * (1.0 if arch["license_required"] else 0.4)
        if rng.random() < risk:
            fine = INSPECTION_FINE
            events.append({
                "tone": "bad",
                "text": f"An inspector checked your papers. No licence: ₹{INSPECTION_FINE:,.0f} fine.",
            })

    days: list[dict[str, Any]] = []
    revenue = cogs = spoil_cost = restock_spend = 0.0
    sold_total = missed_stock = missed_capacity = spoiled_total = restocked_units = 0

    for d, (day_name, day_mult) in enumerate(WEEKDAYS):
        if st["par_level"] > 0 and open_for_business:
            need = max(0, st["par_level"] - st["stock"])
            unit_price = arch["unit_cost"] * STANDING_ORDER_MARKUP
            affordable = int(max(0.0, st["cash"]) // unit_price)
            qty = min(need, affordable)
            if qty > 0:
                cost = qty * unit_price
                st["cash"] = _money(st["cash"] - cost)
                st["stock"] += qty
                st["inventory_value"] = _money(st["inventory_value"] + cost)
                restock_spend += cost
                restocked_units += qty

        if not open_for_business or d == breakdown_day:
            days.append({"day": day_name, "customers": 0, "sold": 0, "missed": 0, "revenue": 0.0, "closed": True})
            continue

        noise = rng.uniform(0.86, 1.14)
        footfall = SPOTS[st["spot"]]["footfall"] * cal_mult * day_mult * noise
        demand = int(round(footfall * _conversion(st, st["price"], st["spot"])))
        sold = min(demand, st["stock"], cap)
        if sold < demand:
            missed_capacity += max(0, demand - cap)
            missed_stock += max(0, min(demand, cap) - sold)

        avg_cost = _avg_unit_cost(st)
        st["stock"] -= sold
        st["inventory_value"] = _money(max(0.0, st["inventory_value"] - sold * avg_cost))
        day_rev = sold * st["price"]
        revenue += day_rev
        cogs += sold * avg_cost
        st["cash"] = _money(st["cash"] + day_rev)
        sold_total += sold

        spoiled = 0
        if arch["perishable"] and st["stock"] > 0:
            spoiled = int(round(st["stock"] * arch["spoil_rate"]))
            if spoiled:
                cost = spoiled * _avg_unit_cost(st)
                st["stock"] -= spoiled
                st["inventory_value"] = _money(max(0.0, st["inventory_value"] - cost))
                spoil_cost += cost
                spoiled_total += spoiled

        days.append({
            "day": day_name,
            "customers": demand,
            "sold": sold,
            "missed": demand - sold,
            "revenue": _money(day_rev),
            "spoiled": spoiled,
            "closed": False,
        })

    rent = SPOTS[st["spot"]]["rent"] if st["spot"] else 0.0
    wages = st["helpers"] * HELPER_WAGE
    ambassador = AMBASSADOR_FEE if st["ambassador"] else 0.0
    emi = interest = 0.0
    if st["loan"]["weeks_left"] > 0:
        emi = st["loan"]["weekly_payment"]
        interest = emi - st["loan"]["principal_weekly"]
        st["loan"]["balance"] = _money(max(0.0, st["loan"]["balance"] - emi))
        st["loan"]["weeks_left"] -= 1
        if st["loan"]["weeks_left"] == 0:
            st["loan"] = {"balance": 0.0, "weekly_payment": 0.0, "weeks_left": 0, "principal_weekly": 0.0}
            if st["took_loan"] and st["milestones"]["debt_free"] is None:
                st["milestones"]["debt_free"] = week

    bills = rent + wages + ambassador + emi + fine + repair_cost
    st["cash"] = _money(st["cash"] - bills)

    one_offs = st["week_expenses"]
    operating_profit = revenue - cogs - spoil_cost - storm_loss - rent - wages - ambassador - interest - fine - repair_cost - one_offs

    if restocked_units:
        _add_ledger(st, "Supplier", f"Standing order deliveries ({restocked_units} {arch['units']})",
                    -restock_spend, kind="restock")
    if revenue > 0:
        _add_ledger(st, st["startup_name"], f"Sales ({sold_total} {arch['units']})", revenue, kind="income")
    for label, amt in (
        (f"Rent · {SPOTS[st['spot']]['name']}" if st["spot"] else "", rent),
        (f"Wages · {st['helpers']} helper(s)", wages),
        ("Ambassador fee", ambassador),
        ("Loan instalment", emi),
        ("Inspection fine", fine),
        ("Equipment repair", repair_cost),
    ):
        if amt > 0:
            _add_ledger(st, "Weekly bills", label, -amt, kind="bill")

    # Reputation, awareness, quality drift
    demand_total = sold_total + missed_stock + missed_capacity
    missed_ratio = (missed_stock + missed_capacity) / demand_total if demand_total else 0.0
    if open_for_business and sold_total > 0:
        if missed_ratio < 0.1:
            st["reputation"] += 2.0
        else:
            st["reputation"] -= min(8.0, missed_ratio * 15.0)
        if st["quality"] >= 65:
            st["reputation"] += 1.0
        if st["price"] > arch["reference_price"] * 1.4:
            st["reputation"] -= 1.5
    st["reputation"] = _clamp(st["reputation"], 10.0, 100.0)
    st["awareness"] = _clamp(st["awareness"] * 0.75 + (10.0 if st["ambassador"] else 0.0), 0.0, 100.0)
    floor_q = EQUIPMENT_QUALITY.get(st["equipment"], 40.0) if st["equipment"] else 40.0
    st["quality"] = max(floor_q, st["quality"] - 1.0)
    if st["equipment"]:
        st["equipment_value"] = _money(st["equipment_value"] * 0.97)

    missed_revenue = (missed_stock + missed_capacity) * st["price"]

    t = st["totals"]
    t["revenue"] = _money(t["revenue"] + revenue)
    t["operating_profit"] = _money(t["operating_profit"] + operating_profit)
    t["units_sold"] += sold_total
    t["spoilage"] = _money(t["spoilage"] + spoil_cost)
    t["storm_loss"] = _money(t["storm_loss"] + storm_loss)
    t["fines"] = _money(t["fines"] + fine)
    t["repairs"] = _money(t["repairs"] + repair_cost)
    t["missed_revenue"] = _money(t["missed_revenue"] + missed_revenue)
    t["interest"] = _money(t["interest"] + interest)

    # Notes: plain explanations of what moved the numbers
    if not open_for_business:
        missing = []
        if not st["spot"]:
            missing.append("a spot")
        if not st["equipment"]:
            missing.append("equipment")
        notes.append({"tone": "bad", "text": f"You never opened. You still need {' and '.join(missing)}."})
    else:
        if sold_total == 0 and st["stock"] == 0 and restocked_units == 0:
            notes.append({"tone": "bad", "text": f"Your shelves were empty all week. {missed_stock} customers left "
                          f"(about ₹{missed_stock * st['price']:,.0f} in sales). Buy stock or set a standing order."})
        elif missed_stock > 0:
            notes.append({"tone": "bad", "text": f"You ran out of stock and turned away {missed_stock} customers "
                          f"(about ₹{missed_stock * st['price']:,.0f} in sales)."})
        if missed_capacity > 0:
            notes.append({"tone": "bad", "text": f"You could only serve {cap} {arch['units']} a day. {missed_capacity} "
                          "people gave up during the rush. A helper or bigger setup adds capacity."})
        if spoiled_total > 0:
            notes.append({"tone": "bad", "text": f"{spoiled_total} {arch['units']} went stale (₹{spoil_cost:,.0f}). "
                          "Buy closer to what you sell."})
        if revenue > 0 and rent / revenue > 0.35:
            notes.append({"tone": "neutral", "text": f"Rent ate {rent / revenue * 100:.0f}% of your sales this week."})
        if st["price"] < arch["unit_cost"] * 1.3:
            notes.append({"tone": "bad", "text": f"At ₹{st['price']:,.0f} you keep only "
                          f"₹{st['price'] - arch['unit_cost']:,.0f} per sale. Busy stall, thin wallet."})
        elif st["price"] > arch["reference_price"] * 1.35:
            notes.append({"tone": "neutral", "text": "You're well above the usual campus price. Plenty of people "
                          "looked, few bought."})
        if not arch["perishable"] and sold_total > 0 and st["stock"] > sold_total * 5:
            notes.append({"tone": "neutral", "text": f"About {st['stock'] // max(1, sold_total)} weeks of stock left "
                          f"on the shelf (₹{st['inventory_value']:,.0f} tied up)."})
        if fine:
            notes.append({"tone": "bad", "text": f"The ₹{fine:,.0f} fine was avoidable with a ₹{LICENSE_FEE:,.0f} licence."})
        if cal_mult >= 1.2:
            notes.append({"tone": "good", "text": f"{cal_label} brought extra people past your stall."})
        elif cal_mult <= 0.75:
            notes.append({"tone": "neutral", "text": f"{cal_label}: fewer students out and about."})
    if operating_profit > 0:
        notes.append({"tone": "good", "text": f"Profitable week: ₹{operating_profit:,.0f}."})

    # Milestones
    ms = st["milestones"]
    if sold_total > 0 and ms["first_sale"] is None:
        ms["first_sale"] = week
    if operating_profit > 0:
        st["profit_streak"] += 1
        if ms["first_profit"] is None:
            ms["first_profit"] = week
    else:
        st["profit_streak"] = 0
    if st["profit_streak"] >= 3 and ms["streak3"] is None:
        ms["streak3"] = week
    if t["setup_spend"] > 0 and t["operating_profit"] >= t["setup_spend"] and ms["payback"] is None:
        ms["payback"] = week
    if net_worth(st) >= 40_000 and ms["net40"] is None:
        ms["net40"] = week

    report = {
        "week": week,
        "calendar": cal_label,
        "price": st["price"],
        "days": days,
        "units_sold": sold_total,
        "missed_stock": missed_stock,
        "missed_capacity": missed_capacity,
        "spoiled": spoiled_total,
        "restocked": restocked_units,
        "revenue": _money(revenue),
        "cogs": _money(cogs),
        "spoilage_cost": _money(spoil_cost),
        "storm_loss": _money(storm_loss),
        "rent": _money(rent),
        "wages": _money(wages),
        "ambassador": _money(ambassador),
        "interest": _money(interest),
        "loan_payment": _money(emi),
        "fine": _money(fine),
        "repair": _money(repair_cost),
        "one_off_expenses": _money(one_offs),
        "operating_profit": _money(operating_profit),
        "cash_end": st["cash"],
        "net_worth_end": net_worth(st),
        "events": events,
        "notes": notes,
    }
    report["decision"] = strategies.judge_week(report, st)
    st["last_decision"] = report["decision"]
    st["reports"].append(report)

    st["week_expenses"] = 0.0
    st["boosts_this_week"] = 0
    st["week"] = week + 1

    if st["cash"] < 0:
        st["status"] = "bankrupt"
    elif st["week"] > TOTAL_WEEKS:
        st["status"] = "finished"
        st["week"] = TOTAL_WEEKS
    if st["status"] != "active":
        if st["status"] == "finished" and t["wasteful_count"] == 0 and ms["clean_books"] is None:
            ms["clean_books"] = week
        st["final_report"] = _final_report(st)

    return st, report


def _final_report(st: dict[str, Any]) -> dict[str, Any]:
    t = st["totals"]
    nw = net_worth(st)
    roi = (nw - STARTING_CASH) / STARTING_CASH * 100
    avoidable = t["spoilage"] + t["storm_loss"] + t["fines"] + t["repairs"] + t["wasteful_spend"]
    base = max(1.0, t["total_outflow"])
    loss_score = _clamp(100 - avoidable / base * 250 - t["risky_count"] * 3 + t["smart_skips"] * 2, 0, 100)
    composite = 0.55 * _clamp(30 + roi * 0.7, 0, 100) + 0.45 * loss_score
    if st["status"] == "bankrupt":
        composite = min(composite, 30)
    grade = "A" if composite >= 85 else "B" if composite >= 70 else "C" if composite >= 55 else "D" if composite >= 40 else "F"
    reports = st["reports"]
    best = max(reports, key=lambda r: r["operating_profit"]) if reports else None
    worst = min(reports, key=lambda r: r["operating_profit"]) if reports else None
    return {
        "status": st["status"],
        "weeks_played": len(reports),
        "net_worth": nw,
        "roi_pct": _money(roi),
        "revenue": t["revenue"],
        "operating_profit": t["operating_profit"],
        "units_sold": t["units_sold"],
        "avoidable_losses": {
            "Stale stock": t["spoilage"],
            "Storm damage": t["storm_loss"],
            "Inspection fines": t["fines"],
            "Uninsured repairs": t["repairs"],
            "Purchases flagged as wasteful": t["wasteful_spend"],
        },
        "avoidable_total": _money(avoidable),
        "missed_revenue": t["missed_revenue"],
        "interest_paid": t["interest"],
        "risky_buys": t["risky_count"],
        "wasteful_buys": t["wasteful_count"],
        "smart_skips": t["smart_skips"],
        "loss_avoidance_score": round(loss_score),
        "grade": grade,
        "best_week": {"week": best["week"], "profit": best["operating_profit"]} if best else None,
        "worst_week": {"week": worst["week"], "profit": worst["operating_profit"]} if worst else None,
    }


# ---------------------------------------------------------------------------
# Client payload
# ---------------------------------------------------------------------------

def _checklist(st: dict[str, Any]) -> list[dict[str, Any]]:
    arch = _arch(st)
    items = [
        ("spot", "Rent a spot to sell from", bool(st["spot"]), "estates"),
        ("equipment", "Buy equipment", bool(st["equipment"]), "equipment"),
        ("stock", "Buy stock to sell", st["stock"] > 0 or st["par_level"] > 0, "wholesale"),
    ]
    if arch["license_required"]:
        items.append(("license", "Get a food licence", st["license"], "office"))
    items.append(("first_week", "Open for your first week", bool(st["reports"]), None))
    return [{"id": i, "label": label, "done": done, "place": place} for i, label, done, place in items]


def _notebook(st: dict[str, Any]) -> list[str]:
    arch = _arch(st)
    tips: list[str] = []
    if not st["spot"]:
        tips.append("Start cheap. A quiet spot with low rent lets you learn without bleeding cash.")
    if st["spot"] and not st["research"]["survey"]:
        tips.append("A ₹300 survey tells you what price people will actually pay at your spot.")
    if arch["perishable"] and st["par_level"] == 0 and st["equipment"]:
        tips.append("Stock goes stale. A standing order tops you up every morning so you never hold too much.")
    if arch["license_required"] and not st["license"]:
        tips.append("Food stalls without a licence risk a ₹2,500 fine whenever an inspector walks by.")
    last = st["reports"][-1] if st["reports"] else None
    if last and last["missed_capacity"] > last["units_sold"] * 0.2:
        tips.append("You're turning people away at rush hour. More capacity is now worth paying for.")
    if last and last["operating_profit"] < 0 and last["rent"] > last["revenue"] * 0.4:
        tips.append("Rent is eating your sales. A cheaper spot or a better price could fix this week's loss.")
    if st["loan"]["weeks_left"] > 0 and st["cash"] > st["loan"]["balance"] + weekly_bills(st) * 2:
        tips.append("You have enough cash to clear the loan and stop paying interest.")
    return tips[:3]


def serialize(game_id: int, st: dict[str, Any]) -> dict[str, Any]:
    arch = _arch(st)
    cal_label, cal_mult = _calendar(st["week"])
    upcoming = []
    for w in range(st["week"], min(TOTAL_WEEKS, st["week"] + 3) + 1):
        label, mult = _calendar(w)
        upcoming.append({
            "week": w,
            "label": label,
            "outlook": "busy" if mult >= 1.15 else "slow" if mult <= 0.8 else "normal",
        })
    public = {k: v for k, v in st.items() if k not in {"seed", "ledger", "reports", "final_report", "last_decision"}}
    return {
        "id": game_id,
        "archetype": {k: arch[k] for k in ("id", "name", "unit", "units", "unit_cost", "reference_price", "perishable", "pitch")},
        "state": public,
        "week_label": cal_label,
        "week_outlook": "busy" if cal_mult >= 1.15 else "slow" if cal_mult <= 0.8 else "normal",
        "upcoming": upcoming,
        "total_weeks": TOTAL_WEEKS,
        "capacity": capacity(st),
        "weekly_bills": weekly_bills(st),
        "net_worth": net_worth(st),
        "places": PLACES,
        "items": build_items(st),
        "checklist": _checklist(st),
        "notebook": _notebook(st),
        "milestones": [
            {"id": mid, "label": label, "description": desc, "week": st["milestones"][mid]}
            for mid, label, desc in MILESTONES
        ],
        "ledger": list(reversed(st["ledger"]))[:60],
        "reports": st["reports"],
        "final_report": st["final_report"],
        "spot_name": SPOTS[st["spot"]]["name"] if st["spot"] else None,
        "equipment_name": arch["equipment_name"][st["equipment"]] if st["equipment"] else None,
        "decision": st.get("last_decision"),
    }


def archetype_cards() -> list[dict[str, Any]]:
    return [
        {
            "id": a["id"],
            "name": a["name"],
            "unit": a["unit"],
            "unit_cost": a["unit_cost"],
            "reference_price": a["reference_price"],
            "perishable": a["perishable"],
            "license_required": a["license_required"],
            "starter_setup": a["equipment_price"]["basic"],
            "pitch": a["pitch"],
        }
        for a in ARCHETYPES.values()
    ]
