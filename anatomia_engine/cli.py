"""CLI interface for agents.  Output is JSON-first.

Usage (JSON mode is the default):
  python -m anatomia_engine presets
  python -m anatomia_engine build --preset average_male --out build/average
  python -m anatomia_engine oracle --model build/average/model.glb --op height
  python -m anatomia_engine preview --model build/average/model.glb --out build/average/preview
  python -m anatomia_engine validate --model build/average/model.glb
  python -m anatomia_engine compare --old a.json --new b.json
"""
import argparse
import dataclasses
import json
import os
import sys
import time

import numpy as np

from . import anatomy as an
from . import pipeline as pl
from . import mesh_stats as ms
from . import preview as pv
from . import export as ex
from . import validate as vv
from . import compare as cmp_
from .oracle import Oracle


def _json_print(obj):
    print(json.dumps(obj, indent=2, default=str))


def _load_model_from_dir(path):
    """Load a model dir (containing model.glb) or a mesh file directly."""
    if os.path.isdir(path):
        for ext in ["glb", "obj", "stl"]:
            cand = os.path.join(path, f"model.{ext}")
            if os.path.exists(cand):
                return cand
        raise FileNotFoundError(f"no model file found in {path}")
    if os.path.exists(path):
        return path
    raise FileNotFoundError(path)


def cmd_presets(_args):
    out = {}
    for name, preset in an.PRESETS.items():
        out[name] = {
            "height_m": preset.height_m,
            "chest": preset.chest, "pelvis": preset.pelvis,
            "waist": preset.waist, "shoulder": preset.shoulder,
            "muscle": preset.muscle, "neck": preset.neck, "depth": preset.depth,
        }
    _json_print({"presets": out})


def cmd_build(args):
    preset_name = args.preset
    height = args.height
    outdir = args.out
    os.makedirs(outdir, exist_ok=True)

    t0 = time.time()
    model = pl.build(preset_name, height_m=height, arms=args.arms)
    elapsed = time.time() - t0

    # export meshes
    export_result = {}
    for ext in ["obj", "stl", "glb"]:
        path = os.path.join(outdir, f"model.{ext}")
        export_result[ext] = ex.export_mesh(model.mesh, path)

    # validation report
    report = vv.validate(model)
    report["build"] = {
        "preset": preset_name,
        "height_m": model.height_m,
        "build_time_s": elapsed,
        "vertices": model.vertex_count,
        "faces": model.face_count,
        "spacing_m": model.meta.get("spacing_m"),
    }
    report["exports"] = export_result
    report["geometry"] = model.to_json()

    with open(os.path.join(outdir, "report.json"), "w") as f:
        json.dump(report, f, indent=2, default=str)

    # preview (multi-angle PNGs)
    preview_paths = []
    if not args.no_preview:
        pdir = os.path.join(outdir, "preview")
        preview_paths = pv.render_all(model.mesh, pdir)
        _write_index(outdir, report, preview_paths)

    # metadata snapshot (provenance)
    with open(os.path.join(outdir, "meta.json"), "w") as f:
        preset = an.PRESETS[preset_name]
        preset = dataclasses.replace(
            preset,
            arms=args.arms if args.arms is not None else preset.arms,
            height_m=model.height_m)
        json.dump({
            "preset": preset_name,
            "height_m": model.height_m,
            "preset_full": {k: getattr(preset, k) for k in ["height_m", "chest", "pelvis", "waist", "shoulder", "muscle", "neck", "depth", "arms"]},
            "meta": model.meta,
            "landmarks": {k: v for k, v in model.landmarks.items()},
        }, f, indent=2, default=str)

    _json_print({
        "outdir": outdir,
        "preset": preset_name,
        "height_m": model.height_m,
        "build_time_s": round(elapsed, 2),
        "vertices": model.vertex_count,
        "faces": model.face_count,
        "overall": report["overall"],
        "exports": {k: v.get("match") for k, v in export_result.items()},
        "preview_count": len(preview_paths),
        "report": os.path.join(outdir, "report.json"),
    })


def _write_index(outdir, report, preview_paths):
    views = []
    if preview_paths:
        for p in preview_paths:
            label = os.path.basename(p).replace("preview_", "").replace(".png", "")
            views.append(f'<figure><img src="{os.path.join("preview", os.path.basename(p))}" alt="{label}"><figcaption>{label}</figcaption></figure>')
    checks = report.get("checks", [])
    check_html = ""
    for c in checks:
        cls = {"PASS": "pass", "FAIL": "fail", "WARN": "warn"}.get(c["status"], "warn")
        check_html += f'<div class="check"><b>{c["name"]}</b><br><span class="{cls}">{c["status"]}</span> · {c["measured"]}</div>'
    preset = report.get("build", {}).get("preset", "")
    height = report.get("build", {}).get("height_m", "")
    verts = report.get("build", {}).get("vertices", "")
    faces = report.get("build", {}).get("faces", "")
    overall = report.get("overall", "")
    html = f"""<!doctype html>
<html lang="pt-PT">
<head><meta charset="utf-8"><title>ANATOMIA ENGINE — preview</title>
<style>
  body{{background:#15151a;color:#e8e6e3;font-family:system-ui,sans-serif;margin:0;padding:24px;}}
  h1{{font-size:18px;letter-spacing:.08em;color:#d6d3ce;}}
  .meta{{font-size:13px;color:#9a968d;margin-bottom:16px;}}
  .grid{{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px;}}
  figure{{margin:0;background:#1c1c22;border-radius:8px;overflow:hidden;}}
  img{{width:100%;display:block;}}
  figcaption{{padding:6px;font-size:11px;text-align:center;color:#b9b4aa;text-transform:uppercase;letter-spacing:.08em;}}
  .report{{margin-top:22px;font-size:12px;color:#a39e93;}}
  .checks{{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:6px;margin-top:10px;}}
  .check{{background:#1c1c22;border-radius:6px;padding:8px;}}
  .check b{{font-size:10px;text-transform:uppercase;letter-spacing:.06em;color:#7d796e;}}
  .pass{{color:#6fd08a;}} .fail{{color:#e07070;}} .warn{{color:#e0b060;}}
</style></head><body>
<h1>ANATOMIA ENGINE — PREVIEW</h1>
<div class="meta">preset: {preset} · height: {height} · {verts} vertices · {faces} faces · overall: {overall}</div>
<div class="grid">{"".join(views)}</div>
<div class="report"><div class="checks">{check_html}</div></div>
</body></html>"""
    with open(os.path.join(outdir, "index.html"), "w") as f:
        f.write(html)


def cmd_validate(args):
    path = _load_model_from_dir(args.model)
    import trimesh
    mesh = trimesh.load(path, force="mesh")
    audit = ms.audit(mesh)
    _json_print({
        "model_path": path,
        "mesh_audit": audit,
        "note": "Loaded from disk; analytic landmarks/proportions unavailable (UNKNOWN)",
    })


def cmd_oracle(args):
    path = _load_model_from_dir(args.model)
    import trimesh
    # oracle needs a model with landmarks/regions; if missing, provide BODY-like stub
    # For simplicity, the agent is expected to build via `build` (which stores landmarks).
    # Here we only support mesh-level queries.
    mesh = trimesh.load(path, force="mesh")
    from .pipeline import HumanModel
    model = HumanModel(preset="unknown", height_m=float(np.asarray(mesh.bounds[1] - mesh.bounds[0])[1]),
                       mesh=mesh, landmarks={}, segments=[], regions=np.array(["torso"] * len(mesh.vertices), dtype=object),
                       vertex_count=len(mesh.vertices), face_count=len(mesh.faces),
                       bbox=mesh.bounds)
    oracle = Oracle(model)
    op = args.op
    if op == "height":
        ans = oracle.height()
    elif op == "volume":
        ans = oracle.volume()
    elif op == "surface_area":
        ans = oracle.surface_area()
    elif op == "bbox":
        ans = oracle.bbox()
    elif op == "centroid":
        ans = oracle.centroid()
    elif op == "inside":
        pt = [float(v) for v in args.point.split(",")]
        ans = oracle.inside(pt)
    elif op == "surface_distance":
        pt = [float(v) for v in args.point.split(",")]
        ans = oracle.surface_distance(pt)
    elif op == "raycast":
        o = [float(v) for v in args.origin.split(",")]
        d = [float(v) for v in args.direction.split(",")]
        ans = oracle.raycast(o, d)
    elif op == "knee_clearance":
        ans = oracle.knee_clearance()
    elif op == "summary":
        ans = oracle.summary()
    elif op == "region_extent":
        ans = oracle.region_extent(args.region)
    elif op == "sphere_distance":
        pt = [float(v) for v in args.point.split(",")]
        ans = oracle.sphere_distance(pt, float(args.radius))
    else:
        raise SystemExit(f"unknown oracle op: {op}")
    if hasattr(ans, "to_dict"):
        _json_print(ans.to_dict())
    else:
        _json_print(ans)


def cmd_preview(args):
    path = _load_model_from_dir(args.model)
    import trimesh
    mesh = trimesh.load(path, force="mesh")
    pdir = args.out or "preview"
    paths = pv.render_all(mesh, pdir, max_faces=args.max_faces)
    _json_print({"preview_paths": paths})


def cmd_compare(args):
    old = cmp_.load(args.old)
    new = cmp_.load(args.new)
    d = cmp_.compare(old, new)
    _json_print(d)


def main(argv=None):
    parser = argparse.ArgumentParser(prog="anatomia_engine", description="ANATOMIA ENGINE — AI-native 3D human modeling")
    sub = parser.add_subparsers(dest="cmd", required=True)

    sub.add_parser("presets").set_defaults(func=cmd_presets)

    p_build = sub.add_parser("build")
    p_build.add_argument("--preset", required=True, choices=sorted(an.PRESETS.keys()))
    p_build.add_argument("--height", type=float, default=None)
    p_build.add_argument("--arms", choices=["down", "out"], default=None,
                         help="arm pose: 'down' (standing) or 'out' (T-pose). Default: preset default")
    p_build.add_argument("--out", required=True, help="output directory")
    p_build.add_argument("--no-preview", action="store_true")
    p_build.set_defaults(func=cmd_build)

    p_val = sub.add_parser("validate")
    p_val.add_argument("--model", required=True)
    p_val.set_defaults(func=cmd_validate)

    p_or = sub.add_parser("oracle")
    p_or.add_argument("--model", required=True)
    p_or.add_argument("--op", required=True,
                      choices=["height", "volume", "surface_area", "bbox", "centroid",
                               "inside", "surface_distance", "raycast", "knee_clearance",
                               "region_extent", "sphere_distance", "summary"])
    p_or.add_argument("--point", default=None, help="x,y,z comma-separated")
    p_or.add_argument("--origin", default=None)
    p_or.add_argument("--direction", default=None)
    p_or.add_argument("--region", default="torso")
    p_or.add_argument("--radius", default="0.05")
    p_or.set_defaults(func=cmd_oracle)

    p_pv = sub.add_parser("preview")
    p_pv.add_argument("--model", required=True)
    p_pv.add_argument("--out", default=None)
    p_pv.add_argument("--max-faces", type=int, default=None)
    p_pv.set_defaults(func=cmd_preview)

    p_cmp = sub.add_parser("compare")
    p_cmp.add_argument("--old", required=True)
    p_cmp.add_argument("--new", required=True)
    p_cmp.set_defaults(func=cmd_compare)

    args = parser.parse_args(argv)
    args.func(args)


if __name__ == "__main__":
    main()
