"""Download the public datasets VentureVille checks its models against.

Run from the project root:

    python backend/scripts/fetch_external_datasets.py

Everything is written to ``datasets/external``:

* ``raw/``                      untouched API responses, one file per request
* ``worldbank_indicators.csv``  tidy long table built from the raw files
* ``manifest.json``             source URLs, licences, retrieval time, row counts, SHA-256

Only the Python standard library is used so the script runs anywhere.
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import sys
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = ROOT / "datasets" / "external"
RAW_DIR = OUT_DIR / "raw"

WB_BASE = (
    "https://api.worldbank.org/v2/country/{countries}/indicator/{code}"
    "?format=json&per_page=1000&date={start}:{end}&source={source}"
)
WB_COUNTRIES = "IND;WLD;LMC"
WB_LICENCE = "CC BY 4.0 (World Bank Open Data terms of use)"
WDI, DOING_BUSINESS, ENTERPRISE_SURVEYS = 2, 1, 13
WB_INDICATORS: dict[str, tuple[int, str]] = {
    "FP.CPI.TOTL.ZG": (WDI, "Supplier price drift in the planner and game"),
    "FR.INR.LEND": (WDI, "Interest charged on game bank loans"),
    "FR.INR.RINR": (WDI, "Real cost of borrowing after inflation"),
    "IC.BUS.NDNS.ZS": (WDI, "How common new company registrations are"),
    "IC.BUS.NREG": (WDI, "Number of new companies registered"),
    "NY.GNP.PCAP.CN": (WDI, "Income per person in rupees, to convert cost shares"),
    "SL.UEM.1524.ZS": (WDI, "Youth unemployment, context for student founders"),
    "NY.GDP.PCAP.KD.ZG": (WDI, "Income growth, context for demand"),
    "FS.AST.PRVT.GD.ZS": (WDI, "How much bank credit reaches private businesses"),
    "IC.REG.DURS.MA.DY": (DOING_BUSINESS, "Days needed to register a business"),
    "IC.REG.PROC.MA.NO": (DOING_BUSINESS, "Number of steps to register a business"),
    "IC.REG.COST.PC.MA.ZS": (DOING_BUSINESS, "Cost to register a business, as a share of income"),
    "IC.FRM.FIN.FIN10": (ENTERPRISE_SURVEYS, "Collateral banks ask for, as a share of the loan"),
    "IC.FRM.FIN.FIN11": (ENTERPRISE_SURVEYS, "Share of loans that need collateral"),
    "IC.FRM.FIN.FIN13": (ENTERPRISE_SURVEYS, "Firms that use banks for working capital"),
    "IC.FRM.FIN.FIN14": (ENTERPRISE_SURVEYS, "Firms with a bank loan or credit line"),
    "IC.FRM.FIN.FIN16": (ENTERPRISE_SURVEYS, "Firms that call access to finance a major constraint"),
    "IC.FRM.FIN.FIN21": (ENTERPRISE_SURVEYS, "Firms whose last loan application was rejected"),
    "IC.FRM.INFOR.INFOR1": (ENTERPRISE_SURVEYS, "Firms competing against unregistered sellers"),
}

USER_AGENT = "VentureVille-datathon/1.0 (+https://github.com)"


def fetch(url: str, timeout: float, attempts: int = 3) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/json"})
    for attempt in range(1, attempts + 1):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return resp.read()
        except (urllib.error.URLError, TimeoutError):
            if attempt == attempts:
                raise
    raise AssertionError("unreachable")


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def fetch_worldbank(start: int, end: int, timeout: float) -> tuple[list[dict], list[dict]]:
    rows: list[dict] = []
    files: list[dict] = []
    for code, (source, purpose) in WB_INDICATORS.items():
        url = WB_BASE.format(countries=WB_COUNTRIES, code=code, start=start, end=end, source=source)
        raw_path = RAW_DIR / f"worldbank_{code.replace('.', '_')}.json"
        try:
            body = fetch(url, timeout)
        except (urllib.error.URLError, TimeoutError) as exc:
            print(f"  ! {code}: {exc}", file=sys.stderr)
            files.append({"indicator": code, "url": url, "status": f"failed: {exc}"})
            continue
        raw_path.write_bytes(body)
        payload = json.loads(body)
        records = payload[1] if isinstance(payload, list) and len(payload) > 1 and payload[1] else []
        if not records and isinstance(payload, list) and payload and "message" in payload[0]:
            print(f"  ! {code}: {payload[0]['message']}", file=sys.stderr)
        kept = 0
        for rec in records:
            if rec.get("value") is None:
                continue
            kept += 1
            rows.append({
                "indicator_id": rec["indicator"]["id"],
                "indicator_name": rec["indicator"]["value"],
                "country_iso3": rec.get("countryiso3code") or rec["country"]["id"],
                "country_name": rec["country"]["value"],
                "year": int(rec["date"]),
                "value": rec["value"],
                "wb_source_id": source,
                "used_for": purpose,
            })
        meta = payload[0] if isinstance(payload, list) and payload else {}
        files.append({
            "indicator": code,
            "wb_source_id": source,
            "used_for": purpose,
            "url": url,
            "file": str(raw_path.relative_to(OUT_DIR)).replace("\\", "/"),
            "sha256": sha256(raw_path),
            "source_last_updated": meta.get("lastupdated"),
            "observations": kept,
            "status": "ok" if kept else "no data for these countries",
        })
        print(f"  {code}: {kept} observations")
    rows.sort(key=lambda r: (r["indicator_id"], r["country_iso3"], r["year"]))
    return rows, files


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--start", type=int, default=2000)
    parser.add_argument("--end", type=int, default=datetime.now(timezone.utc).year)
    parser.add_argument("--timeout", type=float, default=45.0)
    args = parser.parse_args()

    RAW_DIR.mkdir(parents=True, exist_ok=True)
    print("World Bank Open Data")
    rows, files = fetch_worldbank(args.start, args.end, args.timeout)
    if not rows:
        print("No data downloaded; existing files were left untouched.", file=sys.stderr)
        return 1

    csv_path = OUT_DIR / "worldbank_indicators.csv"
    with csv_path.open("w", newline="", encoding="utf-8") as fh:
        writer = csv.DictWriter(fh, fieldnames=list(rows[0].keys()))
        writer.writeheader()
        writer.writerows(rows)

    manifest = {
        "retrieved_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "generator": "backend/scripts/fetch_external_datasets.py",
        "datasets": [
            {
                "name": "World Bank World Development Indicators and Doing Business / Enterprise Surveys series",
                "publisher": "The World Bank",
                "homepage": "https://data.worldbank.org/",
                "licence": WB_LICENCE,
                "countries": WB_COUNTRIES.split(";"),
                "years": f"{args.start}-{args.end}",
                "tidy_file": csv_path.name,
                "tidy_rows": len(rows),
                "tidy_sha256": sha256(csv_path),
                "raw_files": files,
            }
        ],
    }
    (OUT_DIR / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(f"Wrote {len(rows)} rows to {csv_path.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
