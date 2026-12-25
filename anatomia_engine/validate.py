"""Autonomous Validation Engine.

Stages: inspect mesh -> measure proportions -> audit landmarks -> clearances
-> verdict.  Every check is a FACT, INFERRED, or UNKNOWN.  No visual judgement.
"""
import numpy as np
import trimesh
from typing import Dict, List

from . import mesh_stats as ms
from .oracle import Oracle
from . import anatomy as an


def _check(id_, name, status, detail, expected, measured):
    return {
        "id": id_,
        "name": name,
        "status": status,          # PASS / FAIL / WARN / UNKNOWN
        "detail": detail,
        "expected": expected,
        "measured": measured,
    }


def proportions_report(model, oracle) -> Dict:
    """Proportion checks from mesh + analytic landmarks (ratios of height)."""
    H = model.height_m
    v = model.mesh.vertices
    lx = np.abs(v[:, 0])
    y = v[:, 1]
    z = v[:, 2]
    out = {}
    # head ratio: crown-to-chin analytic distance (FACT of the model)
    crown = model.landmarks["crown"]
    chin = model.landmarks["chin"]
    out["head_ratio"] = float((crown[1] - chin[1]) / H)  # analytic FACT
    # bbox-derived ratios (FACT of the mesh)
    bb = model.mesh.bounds
    out["height_ratio"] = float((bb[1][1] - bb[0][1]) / H)
    out["width_ratio"] = float((bb[1][0] - bb[0][0]) / H)
    out["depth_ratio"] = float((bb[1][2] - bb[0][2]) / H)
    # shoulder band half-width (deltoid+shoulder width). Only torso-column
    # vertices (z beyond arm-thickness) so extended arms in a T-pose are not
    # mistaken for shoulder width.
    band = (y > 0.74 * H) & (y < 0.85 * H) & (np.abs(z) < 0.11) & (np.abs(z) > 0.05 * H) & (lx < 0.25 * H)
    if np.sum(band) > 10:
        out["shoulder_half_width_ratio"] = float(lx[band].max() / H)
    # waist band half-width: torso-band only, small lateral extent, no arms
    band = (y > 0.50 * H) & (y < 0.60 * H) & (np.abs(z) < 0.11) & (lx < 0.16 * H)
    if np.sum(band) > 10:
        out["waist_half_width_ratio"] = float(lx[band].max() / H)
    return out


def landmark_report(model, oracle) -> List[Dict]:
    rows = []
    for name in ["crown", "chin", "chest_front", "neck_base", "knee_left", "knee_right",
                 "elbow_left", "wrist_left", "shoulder_left", "foot_toe_left"]:
        ans = oracle.landmark_report(name)
        if ans.value is None:
            rows.append({"landmark": name, "status": "UNKNOWN", "detail": ans.note})
            continue
        rows.append({
            "landmark": name,
            "status": "PASS" if ans.value.get("within_0_02m") else "WARN",
            "position_m": ans.value["position"],
            "distance_to_mesh_m": ans.value.get("distance_to_mesh_m"),
            "confidence": ans.confidence,
        })
    return rows


def clearance_report(model, oracle) -> List[Dict]:
    rows = []
    knee = oracle.knee_clearance()
    if knee.value:
        rows.append({
            "pair": "knee_to_knee",
            "distance_m": knee.value["distance_m"],
            "source": knee.source,
            "status": "UNKNOWN" if knee.value["distance_m"] is None else "INFERRED",
        })
    for region, label in [("left_arm", "left_arm_to_torso"), ("right_arm", "right_arm_to_torso")]:
        ans = oracle.clearance(region, "torso")
        if ans.value:
            rows.append({
                "pair": label,
                "distance_m": ans.value["distance_m"],
                "source": ans.source,
                "status": "INFERRED" if ans.value["distance_m"] is not None else "UNKNOWN",
            })
    return rows


def validate(model, oracle=None, include_export=False) -> Dict:
    """Run all checks and return a structured validation report."""
    if oracle is None:
        oracle = Oracle(model)
    mesh = model.mesh
    H = model.height_m

    audit = ms.audit(mesh)
    props = proportions_report(model, oracle)
    landmarks = landmark_report(model, oracle)
    clearances = clearance_report(model, oracle)

    checks = []

    checks.append(_check(
        "mesh_vertices", "sufficient vertex count",
        "PASS" if audit["vertices"] >= 4000 else "FAIL",
        "needs >= 4000 vertices for a credible surface", ">=4000", audit["vertices"]))

    checks.append(_check(
        "mesh_faces", "sufficient face count",
        "PASS" if audit["faces"] >= 5000 else "FAIL",
        "needs >= 5000 triangles", ">=5000", audit["faces"]))

    max_deg = max(10, int(0.001 * audit["faces"]))
    checks.append(_check(
        "degenerate_faces", "no degenerate faces",
        "PASS" if audit["degenerate_faces"] <= max_deg else "FAIL",
        "degenerate (zero-area) faces within MC tolerance", f"<= {max_deg}", audit["degenerate_faces"]))

    checks.append(_check(
        "winding", "consistent face orientation",
        "PASS" if audit["winding_consistent"] else "FAIL",
        "winding must be consistent", "True", audit["winding_consistent"]))

    checks.append(_check(
        "watertight", "watertight surface",
        "PASS" if audit["watertight"] else ("WARN" if audit["boundary_fraction"] < 0.05 else "FAIL"),
        "surface should be watertight; boundary fraction < 5%",
        "watertight", f"fraction={audit['boundary_fraction']:.4f}"))

    checks.append(_check(
        "components", "single connected component",
        "PASS" if audit["components"] == 1 else "FAIL",
        "the body must be one connected surface", "1", audit["components"]))

    checks.append(_check(
        "height", "mesh height matches preset",
        "PASS" if abs(props["height_ratio"] - 1.0) < 0.10 else "FAIL",
        "mesh height within 10% of preset height", f"{H:.3f} m",
        f"{(props['height_ratio'])*H:.3f} m"))

    checks.append(_check(
        "head_ratio", "head proportion within human range",
        "PASS" if 0.10 <= props["head_ratio"] <= 0.16 else "FAIL",
        "chin-to-crown within [0.10, 0.16] of height", "[0.10, 0.16]",
        f"{props['head_ratio']:.3f}"))

    checks.append(_check(
        "shoulder_width", "shoulder width in human range",
        "PASS" if "shoulder_half_width_ratio" in props and 0.10 <= props["shoulder_half_width_ratio"] <= 0.23 else "WARN",
        "shoulder half-width within [0.10, 0.23] of height", "[0.10, 0.23]",
        f"{props.get('shoulder_half_width_ratio', float('nan')):.3f}"))

    waist = props.get("waist_half_width_ratio")
    checks.append(_check(
        "waist_width", "waist human range",
        "PASS" if waist is not None and 0.05 <= waist <= 0.20 else "WARN",
        "waist half-width within [0.05, 0.20] of height", "[0.05, 0.20]",
        f"{waist:.3f}" if waist is not None else "n/a"))

    vol = audit.get("volume_m3")
    checks.append(_check(
        "volume", "plausible human volume",
        "PASS" if vol is not None and not np.isnan(vol) and 0.03 <= vol <= 0.16 else "FAIL",
        "volume within [0.03, 0.16] m3", "[0.03, 0.16] m3", f"{vol:.4f} m3" if vol is not None and not np.isnan(vol) else "n/a"))

    # landmark check timing (report only)
    checks.append(_check(
        "landmarks", "landmarks near surface",
        "PASS" if sum(1 for r in landmarks if r["status"] == "PASS") >= 6 else "WARN",
        ">=6 of 10 landmarks within 2 cm of surface", ">=6",
        f"{sum(1 for r in landmarks if r['status'] == 'PASS')}/10"))

    # clearance
    knee = [c for c in clearances if c["pair"] == "knee_to_knee"]
    if knee:
        d = knee[0]["distance_m"]
        checks.append(_check(
            "knee_clearance", "knee-to-knee gap",
            "PASS" if d is not None and d >= 0.03 else "FAIL",
            "knee-to-knee gap >= 3 cm", ">=0.03 m", f"{d:.3f} m" if d is not None else "n/a"))

    overall = "PASS"
    failed = [c for c in checks if c["status"] == "FAIL"]
    warnings = [c for c in checks if c["status"] == "WARN"]
    if failed:
        overall = "FAIL"
    elif warnings:
        overall = "REVIEW"

    return {
        "model": model.to_json(),
        "mesh_audit": audit,
        "proportions": props,
        "landmarks": landmarks,
        "clearances": clearances,
        "checks": checks,
        "overall": overall,
        "summary": {
            "pass": sum(1 for c in checks if c["status"] == "PASS"),
            "fail": sum(1 for c in checks if c["status"] == "FAIL"),
            "warn": len(warnings),
        },
    }
