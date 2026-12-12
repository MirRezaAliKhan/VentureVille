from __future__ import annotations

import copy
import math
import secrets
from typing import Any

from .schemas import ArenaMoveRequest

CHANNEL_MODIFIERS: dict[str, dict[str, float | str]] = {
    "direct": {"label": "Direct WhatsApp & DMs", "fee_pct": 0.025, "reach_bonus": 1.0, "trust_bonus": 1.0},
    "pickup_hub": {"label": "Campus Pickup Hub", "fee_pct": 0.01, "reach_bonus": 0.94, "trust_bonus": 1.04},
    "marketplace": {"label": "Aggregator Marketplace", "fee_pct": 0.14, "reach_bonus": 1.24, "trust_bonus": 0.96},
    "campus_ambassador": {"label": "Student Ambassadors", "fee_pct": 0.06, "reach_bonus": 1.15, "trust_bonus": 1.08},
}


def generate_room_code() -> str:
    return f"EC-{secrets.token_hex(2).upper()}"


def _money(val: float) -> float:
    return round(float(val), 2)


def build_initial_arena(
    name: str,
    category: str,
    player_name: str,
    venture_name: str,
    base_price: float = 100.0,
    base_unit_cost: float = 62.0,
    max_rounds: int = 8,
) -> tuple[dict[str, Any], list[dict[str, Any]], list[dict[str, Any]]]:
    market_state = {
        "base_market_demand": 1200,
        "reference_price": _money(base_price),
        "base_unit_cost": _money(base_unit_cost),
        "fixed_cost_per_round": 4200.0,
        "price_war_active": False,
        "average_market_price": _money(base_price),
        "last_commentary": "Market is open! Set your Round 1 pricing, ad spend, quality investment, and channel.",
    }

    players = [
        {
            "player_id": "human-1",
            "player_name": player_name,
            "venture_name": venture_name,
            "is_ai": False,
            "ai_style": None,
            "cash": 12000.0,
            "cumulative_profit": 0.0,
            "cumulative_revenue": 0.0,
            "quality": 64.0,
            "brand": 60.0,
            "market_share_pct": 25.0,
            "satisfaction_score": 65.0,
            "sustainability_score": 70.0,
            "multi_score": 65.0,
            "pending_move": None,
        },
        {
            "player_id": "ai-discounter",
            "player_name": "Rival Bot · Blitz",
            "venture_name": "FlashBite Express",
            "is_ai": True,
            "ai_style": "aggressive_discounter",
            "cash": 12000.0,
            "cumulative_profit": 0.0,
            "cumulative_revenue": 0.0,
            "quality": 58.0,
            "brand": 56.0,
            "market_share_pct": 25.0,
            "satisfaction_score": 60.0,
            "sustainability_score": 62.0,
            "multi_score": 60.0,
            "pending_move": None,
        },
        {
            "player_id": "ai-premium",
            "player_name": "Rival Bot · Craft",
            "venture_name": "Artisan Hostel Co.",
            "is_ai": True,
            "ai_style": "quality_leader",
            "cash": 12000.0,
            "cumulative_profit": 0.0,
            "cumulative_revenue": 0.0,
            "quality": 72.0,
            "brand": 66.0,
            "market_share_pct": 25.0,
            "satisfaction_score": 72.0,
            "sustainability_score": 72.0,
            "multi_score": 70.0,
            "pending_move": None,
        },
        {
            "player_id": "ai-balanced",
            "player_name": "Rival Bot · Growth",
            "venture_name": "QuadKart Collective",
            "is_ai": True,
            "ai_style": "balanced_growth",
            "cash": 12000.0,
            "cumulative_profit": 0.0,
            "cumulative_revenue": 0.0,
            "quality": 65.0,
            "brand": 62.0,
            "market_share_pct": 25.0,
            "satisfaction_score": 66.0,
            "sustainability_score": 68.0,
            "multi_score": 66.0,
            "pending_move": None,
        },
    ]

    return market_state, players, []


def _choose_ai_move(
    player: dict[str, Any],
    market_state: dict[str, Any],
    round_num: int,
    lowest_recent_price: float,
) -> dict[str, Any]:
    ref_price = float(market_state["reference_price"])
    avg_price = float(market_state["average_market_price"])
    style = player.get("ai_style")

    if style == "aggressive_discounter":
        # Initiates or escalates price wars on rounds 2+
        target = min(avg_price * 0.91, lowest_recent_price * 0.96) if round_num >= 2 else ref_price * 0.88
        price = max(float(market_state["base_unit_cost"]) * 1.12, target)
        return {
            "price": _money(price),
            "ad_spend": 1800.0 if player["cash"] > 5000 else 800.0,
            "quality_spend": 300.0,
            "channel": "marketplace",
        }
    if style == "quality_leader":
        return {
            "price": _money(ref_price * 1.14),
            "ad_spend": 950.0,
            "quality_spend": 1400.0 if player["cash"] > 4500 else 600.0,
            "channel": "campus_ambassador",
        }
    # balanced_growth
    return {
        "price": _money(avg_price * 0.99),
        "ad_spend": 1300.0 if player["cash"] > 4000 else 700.0,
        "quality_spend": 850.0,
        "channel": "pickup_hub",
    }


def resolve_arena_round(
    market_state: dict[str, Any],
    players: list[dict[str, Any]],
    history: list[dict[str, Any]],
    human_move: ArenaMoveRequest,
    round_num: int,
    active_shocks: list[dict[str, Any]] | None = None,
) -> tuple[dict[str, Any], list[dict[str, Any]], list[dict[str, Any]], dict[str, Any]]:
    ms = copy.deepcopy(market_state)
    pls = copy.deepcopy(players)
    hist = copy.deepcopy(history)

    # Apply human move
    target_player = next((p for p in pls if p["player_id"] == human_move.player_id), None)
    if not target_player:
        raise ValueError("Player not found in this arena room.")

    target_player["pending_move"] = {
        "price": _money(human_move.price),
        "ad_spend": _money(human_move.ad_spend),
        "quality_spend": _money(human_move.quality_spend),
        "channel": human_move.channel,
    }

    # Generate moves for AI players (and any other human players who haven't submitted yet default to balanced)
    lowest_price = min(
        [human_move.price]
        + [float(p["pending_move"]["price"]) for p in pls if p.get("pending_move")]
    )
    for p in pls:
        if p["is_ai"]:
            p["pending_move"] = _choose_ai_move(p, ms, round_num, lowest_price)
        elif p["pending_move"] is None:
            p["pending_move"] = {
                "price": ms["reference_price"],
                "ad_spend": 1000.0,
                "quality_spend": 600.0,
                "channel": "direct",
            }

    # Factor in active Instructor Shocks
    shock_demand_mult = 1.0
    shock_cost_mult = 1.0
    shock_titles: list[str] = []
    for sh in active_shocks or []:
        if sh.get("active", True):
            shock_demand_mult *= float(sh.get("demand_multiplier", 1.0))
            shock_cost_mult *= float(sh.get("cost_multiplier", 1.0))
            shock_titles.append(sh["title"])

    prices = [float(p["pending_move"]["price"]) for p in pls]
    avg_price = sum(prices) / max(1, len(prices))
    min_price = min(prices)
    ref_price = float(ms["reference_price"])
    price_war = min_price <= ref_price * 0.85 or avg_price <= ref_price * 0.90
    ms["price_war_active"] = price_war
    ms["average_market_price"] = _money(avg_price)

    # Shared Market Demand expands slightly when average market price drops
    elasticity_boost = max(0.65, min(1.45, (ref_price / max(1.0, avg_price)) ** 0.7))
    total_market_units = max(
        200,
        int(round(float(ms["base_market_demand"]) * elasticity_boost * shock_demand_mult)),
    )

    # Compute attractiveness score per player (shared market softmax)
    scores: list[float] = []
    for p in pls:
        mv = p["pending_move"]
        ch = CHANNEL_MODIFIERS[mv["channel"]]
        quality_next = min(98.0, max(30.0, p["quality"] + math.sqrt(max(0.0, mv["quality_spend"]) / 150.0) * 2.2 - 1.2))
        p["quality"] = round(quality_next, 1)

        price_score = (avg_price / max(1.0, mv["price"])) * 2.2
        quality_score = (p["quality"] / 65.0) * 1.45
        ad_score = math.sqrt(max(0.0, mv["ad_spend"]) / 400.0) * 0.55
        brand_score = (p["brand"] / 65.0) * 0.8
        raw_attr = (price_score + quality_score + ad_score + brand_score) * float(ch["reach_bonus"])
        scores.append(math.exp(min(6.0, raw_attr * 0.65)))

    total_attr = sum(scores) or 1.0
    unit_cost_now = float(ms["base_unit_cost"]) * shock_cost_mult
    fixed_round = float(ms["fixed_cost_per_round"])

    round_results: list[dict[str, Any]] = []
    for p, attr in zip(pls, scores):
        mv = p["pending_move"]
        ch = CHANNEL_MODIFIERS[mv["channel"]]
        share = attr / total_attr
        units = int(round(total_market_units * share))
        fee_per_unit = mv["price"] * float(ch["fee_pct"])
        contribution = mv["price"] - unit_cost_now - fee_per_unit
        revenue = units * mv["price"]
        gross_margin_total = units * contribution
        opex = fixed_round + mv["ad_spend"] + mv["quality_spend"]
        profit = gross_margin_total - opex

        p["cash"] = _money(p["cash"] + profit)
        p["cumulative_profit"] = _money(p["cumulative_profit"] + profit)
        p["cumulative_revenue"] = _money(p["cumulative_revenue"] + revenue)
        p["market_share_pct"] = _money(share * 100.0)
        p["brand"] = round(min(99.0, max(25.0, p["brand"] + (2.5 if p["quality"] >= 68 else -1.5) * float(ch["trust_bonus"]))), 1)

        # Multi-dimensional leaderboard score (Profit + Satisfaction + Margin Sustainability)
        margin_pct = (contribution / mv["price"] * 100.0) if mv["price"] > 0 else 0.0
        sat = round(min(100.0, max(20.0, p["quality"] * 0.6 + p["brand"] * 0.4)), 1)
        sust = round(min(100.0, max(10.0, 45.0 + margin_pct * 1.1 + (15.0 if p["cash"] > 5000 else -15.0))), 1)
        fin = round(min(100.0, max(10.0, 50.0 + profit / 250.0)), 1)
        multi_score = round((fin * 0.4 + sat * 0.3 + sust * 0.3), 1)

        p["satisfaction_score"] = sat
        p["sustainability_score"] = sust
        p["multi_score"] = multi_score
        p["pending_move"] = None

        round_results.append(
            {
                "player_id": p["player_id"],
                "player_name": p["player_name"],
                "venture_name": p["venture_name"],
                "is_ai": p["is_ai"],
                "price": mv["price"],
                "ad_spend": mv["ad_spend"],
                "quality_spend": mv["quality_spend"],
                "channel": ch["label"],
                "units_sold": units,
                "market_share_pct": p["market_share_pct"],
                "revenue": _money(revenue),
                "profit": _money(profit),
                "ending_cash": p["cash"],
                "contribution_margin_pct": _money(margin_pct),
                "multi_score": multi_score,
            }
        )

    round_results.sort(key=lambda r: r["multi_score"], reverse=True)
    leader = round_results[0]
    commentary_parts = [
        f"Round {round_num}: Shared market cleared {total_market_units:,} units at avg price ₹{avg_price:,.0f}.",
        f"{leader['venture_name']} led with {leader['multi_score']}/100 multi-dimensional score ({leader['market_share_pct']}% share, ₹{leader['profit']:,.0f} profit).",
    ]
    if price_war:
        commentary_parts.append(
            f"PRICE WAR ALERT: Aggressive discounting pulled average market price down to ₹{avg_price:,.0f}, compressing margins for low-differentiation players."
        )
    if shock_titles:
        commentary_parts.append(f"Active Instructor Shock(s): {', '.join(shock_titles)}.")

    commentary = " ".join(commentary_parts)
    ms["last_commentary"] = commentary

    round_entry = {
        "round": round_num,
        "total_market_units": total_market_units,
        "average_market_price": _money(avg_price),
        "price_war_active": price_war,
        "active_shocks": shock_titles,
        "commentary": commentary,
        "results": round_results,
    }
    hist.append(round_entry)

    # Sort players by multi-dimensional score for leaderboard
    pls.sort(key=lambda x: x["multi_score"], reverse=True)
    return ms, pls, hist, round_entry
