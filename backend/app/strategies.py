"""Business principles from public-domain books, and the verdicts the game shows after each decision.

Every source below was published before 1929 and its author died more than a century ago, so the
text is in the public domain in India and the United States. Quotes are short; ``lesson`` is our
own plain-language explanation.
"""

from __future__ import annotations

from typing import Any

SOURCES: dict[str, dict[str, Any]] = {
    "franklin": {"author": "Benjamin Franklin", "work": "The Way to Wealth", "year": 1758},
    "franklin_advice": {"author": "Benjamin Franklin", "work": "Advice to a Young Tradesman", "year": 1748},
    "barnum": {"author": "P. T. Barnum", "work": "The Art of Money Getting", "year": 1880},
    "smith": {"author": "Adam Smith", "work": "The Wealth of Nations", "year": 1776},
    "kautilya": {"author": "Kautilya", "work": "Arthashastra, tr. R. Shamasastry", "year": 1915},
    "wattles": {"author": "Wallace D. Wattles", "work": "The Science of Getting Rich", "year": 1910},
}

PRINCIPLES: dict[str, dict[str, Any]] = {
    "small_leak": {
        "source": "franklin",
        "quote": "Beware of little expenses; a small leak will sink a great ship.",
        "lesson": "Small spends that do not earn money back add up faster than one big mistake.",
    },
    "borrowing": {
        "source": "franklin",
        "quote": "He that goes a borrowing goes a sorrowing.",
        "lesson": "A loan is only worth it when what you buy with it earns more than the interest.",
    },
    "needless_buying": {
        "source": "franklin",
        "quote": "Buy what thou hast no need of, and ere long thou shalt sell thy necessaries.",
        "lesson": "Buying things before the business needs them drains the cash you will need later.",
    },
    "keep_shop": {
        "source": "franklin",
        "quote": "Keep thy shop, and thy shop will keep thee.",
        "lesson": "Steady attention to the basics (stock, price, opening every week) is what pays.",
    },
    "time_money": {
        "source": "franklin_advice",
        "quote": "Remember that time is money.",
        "lesson": "Every week the stall is not selling is income you cannot get back.",
    },
    "location": {
        "source": "barnum",
        "quote": "Select the right location.",
        "lesson": "Where you sell decides how many people walk past. Pay rent only where buyers are.",
    },
    "avoid_debt": {
        "source": "barnum",
        "quote": "Avoid debt.",
        "lesson": "Debt adds a bill every week whether you sell or not.",
    },
    "best_tools": {
        "source": "barnum",
        "quote": "Use the best tools.",
        "lesson": "Equipment matched to your demand lets you serve every customer who arrives.",
    },
    "advertise": {
        "source": "barnum",
        "quote": "Advertise your business.",
        "lesson": "People cannot buy from a stall they have never heard of, but ads only pay if you can serve the extra buyers.",
    },
    "dont_scatter": {
        "source": "barnum",
        "quote": "Do not scatter your powers.",
        "lesson": "Spread money thin over many extras and none of them pays off.",
    },
    "systematic": {
        "source": "barnum",
        "quote": "Be systematic.",
        "lesson": "Licences, insurance and records feel boring but stop surprise losses.",
    },
    "polite_customers": {
        "source": "barnum",
        "quote": "Be polite and kind to your customers.",
        "lesson": "A fair price and a short queue bring people back next week.",
    },
    "money_servant": {
        "source": "barnum",
        "quote": "Money is in some respects like fire; it is a very excellent servant but a terrible master.",
        "lesson": "Control spending with a plan, or the bills will control you.",
    },
    "division_labour": {
        "source": "smith",
        "quote": "The division of labour is limited by the extent of the market.",
        "lesson": "Hire help only when there are enough customers to keep them busy.",
    },
    "consumption": {
        "source": "smith",
        "quote": "Consumption is the sole end and purpose of all production.",
        "lesson": "Make and stock what customers actually buy, not what you hope they buy.",
    },
    "treasury": {
        "source": "kautilya",
        "quote": "All undertakings depend upon finance. Hence foremost attention shall be paid to the treasury.",
        "lesson": "Keep enough cash for several weeks of bills before taking risks.",
    },
    "use_value": {
        "source": "wattles",
        "quote": "Give to every man more in use value than you take from him in cash value.",
        "lesson": "Customers return when what they get feels worth more than what they paid.",
    },
}

KIND_PRINCIPLE = {
    "stock": "consumption",
    "equipment": "best_tools",
    "decor": "use_value",
    "spot": "location",
    "marketing": "advertise",
    "ambassador": "advertise",
    "helper": "division_labour",
    "license": "systematic",
    "insurance": "systematic",
    "loan": "borrowing",
    "prepay": "avoid_debt",
    "research": "location",
    "cancel": "small_leak",
}

WASTEFUL_PRINCIPLE = {
    "stock": "needless_buying",
    "equipment": "needless_buying",
    "marketing": "dont_scatter",
    "ambassador": "small_leak",
    "helper": "division_labour",
    "loan": "avoid_debt",
    "decor": "small_leak",
}

VERDICT_TITLE = {"good": "Good decision", "risky": "Risky decision", "bad": "Bad decision"}


def principle(pid: str) -> dict[str, Any]:
    p = PRINCIPLES[pid]
    return {"id": pid, "quote": p["quote"], "lesson": p["lesson"], **SOURCES[p["source"]]}


def library() -> list[dict[str, Any]]:
    return [principle(pid) for pid in PRINCIPLES]


def _decision(verdict: str, action: str, why: str, pid: str) -> dict[str, Any]:
    return {"verdict": verdict, "title": VERDICT_TITLE[verdict], "action": action, "why": why, "principle": principle(pid)}


def judge_purchase(check: dict[str, Any]) -> dict[str, Any]:
    item = check["item"]
    kind = item["kind"]
    verdict = {"sound": "good", "caution": "risky", "wasteful": "bad"}[check["verdict"]]
    pid = WASTEFUL_PRINCIPLE.get(kind, KIND_PRINCIPLE.get(kind, "money_servant")) if verdict == "bad" \
        else KIND_PRINCIPLE.get(kind, "money_servant")
    if verdict == "risky" and check["runway_weeks_after"] is not None and check["runway_weeks_after"] < 3:
        pid = "treasury"
    reasons = [r["text"] for r in check["reasons"] if r["level"] != "sound"]
    if verdict == "good":
        positives = [r["text"] for r in check["reasons"] if r["level"] == "sound"]
        why = positives[0] if positives else f"{item['name']} fits what your business needs right now."
    else:
        why = reasons[0] if reasons else check["headline"]
    return _decision(verdict, f"Bought: {item['name']}", why, pid)


def judge_skip(check: dict[str, Any]) -> dict[str, Any]:
    item = check["item"]
    if check["verdict"] == "sound":
        return _decision("risky", f"Skipped: {item['name']}",
                         "This one would probably have helped. Saving money is good, but not when it stops you selling.",
                         "time_money")
    pid = "small_leak" if check["verdict"] == "wasteful" else "treasury"
    flagged = next((r["text"] for r in check["reasons"] if r["level"] != "sound"), check["headline"])
    return _decision("good", f"Skipped: {item['name']}",
                     f"You kept ₹{max(0.0, item['price']):,.0f}. The spend check flagged it: {flagged}", pid)


def judge_week(report: dict[str, Any], st: dict[str, Any]) -> dict[str, Any]:
    profit = report["operating_profit"]
    lost = report["missed_stock"] + report["missed_capacity"]
    sold = report["units_sold"]
    action = f"Week {report['week']}: price ₹{report['price']:,.0f}"
    if sold == 0:
        return _decision("bad", action, "Nothing was sold this week, but the bills still came.", "time_money")
    if profit <= 0:
        if report["spoiled"] > 0 and report["spoilage_cost"] >= abs(profit) * 0.3:
            return _decision("bad", action, f"Lost ₹{abs(profit):,.0f}. Stock went stale before it sold.", "consumption")
        return _decision("bad", action, f"Lost ₹{abs(profit):,.0f}. Costs were higher than what the stall earned.",
                         "money_servant")
    if lost > max(5, sold * 0.25):
        pid = "best_tools" if report["missed_capacity"] >= report["missed_stock"] else "keep_shop"
        return _decision("risky", action,
                         f"Made ₹{profit:,.0f}, but {lost} customers left without buying. That is money left on the table.",
                         pid)
    if st.get("reputation", 50) < 40:
        return _decision("risky", action, f"Made ₹{profit:,.0f}, but customers are unhappy. Watch your price and queue.",
                         "polite_customers")
    return _decision("good", action, f"Made ₹{profit:,.0f} and served almost everyone who came.", "keep_shop")
