"""Export + re-import roundtrip (FACT-verified).

Supported: .obj, .stl, .glb, .ply (via trimesh).  Roundtrip is a FACT-checked
regression: the re-imported model must match the original in vertex/face counts.
"""
import json
import numpy as np
import trimesh
from typing import Optional, Dict


def export_mesh(mesh: trimesh.Trimesh, path: str) -> Dict:
    mesh.export(path)
    # verification: re-import
    try:
        re = trimesh.load(path, force='mesh')
        return {
            "path": path,
            "exported": True,
            "vertices_reimported": int(re.vertices.shape[0]),
            "faces_reimported": int(re.faces.shape[0]),
            "vertices_original": int(mesh.vertices.shape[0]),
            "faces_original": int(mesh.faces.shape[0]),
            "match": (int(re.vertices.shape[0]) == int(mesh.vertices.shape[0]) and
                      int(re.faces.shape[0]) == int(mesh.faces.shape[0])),
            "volume_reimported": float(re.volume) if getattr(re, "volume", None) and not np.isnan(re.volume) else None,
        }
    except Exception as e:
        return {"path": path, "exported": True, "error": str(e), "match": False}


def export_all(mesh: trimesh.Trimesh, outdir: str, base: str = "model") -> Dict:
    import os
    os.makedirs(outdir, exist_ok=True)
    out = {}
    for ext in ["obj", "stl", "glb"]:
        path = os.path.join(outdir, f"{base}.{ext}")
        out[ext] = export_mesh(mesh, path)
    return out
