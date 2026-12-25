"""Compare two validation reports (regression check)."""
import json


def load(path):
    with open(path) as f:
        return json.load(f)


def compare(old, new):
    def find(rep, cid):
        for c in rep.get("checks", []):
            if c["id"] == cid:
                return c
        return None

    ids = [c["id"] for c in old.get("checks", [])]
    diff = {}
    for cid in ids:
        o, n = find(old, cid), find(new, cid)
        if o and n:
            diff[cid] = {"old": o["status"], "new": n["status"],
                         "changed": o["status"] != n["status"]}
    vol_old = old.get("mesh_audit", {}).get("volume_m3")
    vol_new = new.get("mesh_audit", {}).get("volume_m3")
    return {
        "model_old": old.get("model", {}).get("preset"),
        "model_new": new.get("model", {}).get("preset"),
        "overall_old": old.get("overall"),
        "overall_new": new.get("overall"),
        "volume_delta": (vol_new - vol_old) if (vol_old is not None and vol_new is not None) else None,
        "checks": diff,
        "regressions": [cid for cid, d in diff.items()
                        if d["changed"] and d["new"] in ("FAIL", "WARN")],
    }
