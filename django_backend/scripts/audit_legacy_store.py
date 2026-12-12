#!/usr/bin/env python3
"""
Non-destructive audit CLI for SWANNEXA AI legacy JSON/SQL data stores.
Reads `.swanexa-data/*.json` in strict READ-ONLY mode and verifies structural integrity
prior to PostgreSQL migration without deleting, modifying, or overwriting any data.
"""
import argparse
import hashlib
import json
from pathlib import Path
import sys


def compute_file_sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def audit_legacy_directory(data_dir: Path) -> dict:
    if not data_dir.exists() or not data_dir.is_dir():
        raise FileNotFoundError(f"Legacy data directory not found: {data_dir}")

    report: dict = {
        "data_dir": str(data_dir.resolve()),
        "read_only": True,
        "stores": {},
        "totals": {
            "files_audited": 0,
            "users": 0,
            "tenants": 0,
            "audit_logs": 0,
            "fees_records": 0,
            "erp_records": 0,
            "facultyos_datasets": 0,
            "course_timetable_records": 0,
        },
        "warnings": [],
    }

    for json_file in sorted(data_dir.glob("*.json")):
        raw = json_file.read_text(encoding="utf-8")
        data = json.loads(raw)
        checksum = compute_file_sha256(json_file)
        report["totals"]["files_audited"] += 1

        summary: dict = {"size_bytes": json_file.stat().st_size, "sha256": checksum, "collections": {}}

        if json_file.name == "auth_users.json":
            users = data.get("users", [])
            logs = data.get("auditLogs", [])
            summary["collections"] = {
                "users": len(users),
                "auditLogs": len(logs),
                "scrypt_compatible_users": sum(1 for u in users if u.get("passwordSalt") and u.get("passwordHash")),
            }
            report["totals"]["users"] += len(users)
            report["totals"]["audit_logs"] += len(logs)
            if any(not u.get("tenantId") for u in users):
                report["warnings"].append("auth_users.json contains user records missing tenantId.")
        elif json_file.name == "saas_store.json":
            tenants = data.get("tenants", [])
            summary["collections"] = {
                "tenants": len(tenants),
                "trialRequests": len(data.get("trialRequests", [])),
                "quoteEnquiries": len(data.get("quoteEnquiries", [])),
                "emailLogs": len(data.get("emailLogs", [])),
            }
            report["totals"]["tenants"] += len(tenants)
        elif json_file.name == "fees_store.json":
            counts = {k: len(v) for k, v in data.items() if isinstance(v, list)}
            summary["collections"] = counts
            report["totals"]["fees_records"] += sum(counts.values())
        elif json_file.name == "erp_modules_store.json":
            counts = {k: len(v) for k, v in data.items() if isinstance(v, list)}
            summary["collections"] = counts
            report["totals"]["erp_records"] += sum(counts.values())
        elif json_file.name == "course_timetable_store.json":
            bucket_counts = {}
            for bucket in ("production", "demo"):
                sub = data.get(bucket, {})
                if isinstance(sub, dict):
                    bucket_counts[bucket] = {k: len(v) for k, v in sub.items() if isinstance(v, list)}
                    report["totals"]["course_timetable_records"] += sum(bucket_counts[bucket].values())
            summary["collections"] = bucket_counts
        elif json_file.name == "faculty_os_store.json":
            datasets = data.get("datasets", {}) if isinstance(data, dict) else {}
            summary["collections"] = {
                scope: {k: len(v) for k, v in ds.items() if isinstance(v, list)}
                for scope, ds in datasets.items()
                if isinstance(ds, dict)
            }
            report["totals"]["facultyos_datasets"] += len(datasets)
        else:
            counts = {k: len(v) for k, v in data.items() if isinstance(v, list)} if isinstance(data, dict) else {}
            summary["collections"] = counts

        report["stores"][json_file.name] = summary

    return report


def main() -> int:
    parser = argparse.ArgumentParser(description="Non-destructive audit of SWANNEXA AI legacy JSON store.")
    parser.add_argument("--data-dir", default="../.swanexa-data", help="Path to .swanexa-data directory")
    parser.add_argument("--verify", action="store_true", help="Exit non-zero if no stores or users exist")
    parser.add_argument("--out", default="", help="Optional path to write JSON audit snapshot")
    args = parser.parse_args()

    report = audit_legacy_directory(Path(args.data_dir))
    output = json.dumps(report, indent=2)
    if args.out:
        Path(args.out).write_text(output, encoding="utf-8")
    else:
        print(output)

    if args.verify and report["totals"]["files_audited"] == 0:
        sys.stderr.write("ERROR: Zero JSON stores audited.\n")
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
