"""The core build pipeline: preset -> SDF primitives -> grid -> marching cubes.

This is the engine's only geometry construction path.  It is deterministic,
atomic (one shot per model) and memory-bounded.
"""
import json
import time
from dataclasses import dataclass, field
from typing import Dict, List, Optional, Tuple

import numpy as np
import trimesh
from skimage.measure import marching_cubes

from . import anatomy as an
from .sdf import build_field


@dataclass
class HumanModel:
    preset: str
    height_m: float
    mesh: trimesh.Trimesh
    landmarks: Dict[str, Tuple[float, float, float]]
    segments: list
    regions: np.ndarray           # per-vertex region label (strings)
    vertex_count: int = 0
    face_count: int = 0
    bbox: Optional[Tuple] = None
    meta: Dict = field(default_factory=dict)

    def to_json(self):
        return {
            "preset": self.preset,
            "height_m": self.height_m,
            "vertex_count": self.vertex_count,
            "face_count": self.face_count,
            "bbox": self.bbox,
            "meta": self.meta,
            "landmark_count": len(self.landmarks),
        }


def segment_to_primitive(seg: "an.Segment") -> Dict:
    """Convert an anatomy Segment into an SDF primitive dict."""
    kind = seg.kind
    if kind == "ellipsoid":
        rx = seg.r0
        ry = seg.extra.get("ry", seg.r0)
        rz = seg.extra.get("rz", seg.r1)
        return {"kind": "ellipsoid",
                "center": [seg.p0[0], seg.p0[1], seg.p0[2]],
                "radii": [rx, ry, rz]}
    elif kind == "tapered_capsule":
        return {"kind": "tapered_capsule",
                "a": [seg.p0[0], seg.p0[1], seg.p0[2]],
                "b": [seg.p1[0], seg.p1[1], seg.p1[2]],
                "r0": seg.r0, "r1": seg.r1,
                "bulge": seg.extra.get("bulge", 0.0),
                "bulge_t": seg.extra.get("bulge_t", 0.0),
                "bulge_width": seg.extra.get("bulge_width", 0.2)}
    elif kind == "box":
        half = [seg.r0, seg.extra.get("half_y", seg.r0), seg.extra.get("half_z", seg.r0)]
        return {"kind": "box",
                "center": [seg.p0[0], seg.p0[1], seg.p0[2]],
                "half": half,
                "radius": seg.extra.get("radius", 0.0)}
    else:
        raise ValueError(f"unknown segment kind {kind}")


def assign_regions(verts: np.ndarray, height: float, arms_out: bool = False) -> np.ndarray:
    """Assign coarse anatomical regions per vertex (analytic y-band rule).

    Classification is INFERRED, not a measured anatomical label.  It exists
    so spatial queries (clearances, segment volumes) can be scoped.
    """
    H = height
    y = verts[:, 1]
    lateral = np.abs(verts[:, 0])
    reg = np.full(len(verts), "torso", dtype=object)
    shoulder_y = 0.80 * H
    neck_base_y = 0.815 * H
    chin_y = 0.868 * H
    knee_y = 0.272 * H
    ankle_y = 0.068 * H
    torso_half = 0.098 * H * 0.90
    if arms_out:
        wrist_y = shoulder_y - 0.015 * H   # T-pose: arm band around shoulder line
    else:
        wrist_y = 0.513 * H

    for i in range(len(verts)):
        if y[i] >= chin_y:
            reg[i] = "head"
        elif y[i] >= neck_base_y:
            reg[i] = "neck"
        elif y[i] >= knee_y and lateral[i] > torso_half:
            # arm or hand
            side = "left" if verts[i, 0] > 0 else "right"
            if y[i] >= wrist_y:
                reg[i] = f"{side}_arm"
            else:
                reg[i] = f"{side}_hand"
        elif y[i] < knee_y:
            side = "left" if verts[i, 0] > 0 else "right"
            if y[i] < ankle_y + 0.025 * H:
                reg[i] = f"{side}_foot"
            else:
                reg[i] = f"{side}_leg"
        else:
            reg[i] = "torso"
    return reg


def build(preset_name: str, height_m: Optional[float] = None,
          spacing: Optional[float] = None, smooth_k: float = 0.026,
          arms: Optional[str] = None,
          return_model: bool = True) -> HumanModel:
    """Build a human model from an anatomical preset. Deterministic.

    `arms` overrides the preset's `arms` pose ('down' or 'out').
    """
    preset = an.get_preset(preset_name)
    if height_m is None:
        height_m = preset.height_m
    import dataclasses
    overrides = {"height_m": height_m}
    if arms is not None:
        overrides["arms"] = arms
    p = dataclasses.replace(preset, **overrides)

    t0 = time.time()
    segs = an.segments(p, height_m)
    prims = [segment_to_primitive(s) for s in segs]

    x_min, x_max, y_min, y_max, z_min, z_max = an.body_bbox(p, height_m, pad=0.14)
    if spacing is None:
        spacing = height_m / 150.0

    ny = int((y_max - y_min) / spacing) + 1
    nx = int((x_max - x_min) / spacing) + 1
    nz = int((z_max - z_min) / spacing) + 1
    # actual per-axis intervals (linspace endpoints).  These MUST be passed to
    # marching_cubes: using the nominal `spacing` when the grid was actually
    # built with a different interval would shift every vertex by a
    # systematic, index-dependent amount.
    dy = (y_max - y_min) / (ny - 1)
    dx = (x_max - x_min) / (nx - 1)
    dz = (z_max - z_min) / (nz - 1)

    ys = np.linspace(y_min, y_max, ny, dtype=np.float32)
    xs = np.linspace(x_min, x_max, nx, dtype=np.float32)
    zs = np.linspace(z_min, z_max, nz, dtype=np.float32)

    # Evaluate SDF in chunks to bound transient memory
    field_grid = np.empty((ny, nx, nz), dtype=np.float32)
    # process in y-bands (contiguous points) to limit allocations
    for iy in range(ny):
        y = ys[iy]
        pts = np.stack(np.meshgrid([y], xs, zs, indexing="ij"), axis=-1)
        pts = pts.reshape(-1, 3)           # columns: (y, x, z)? careful
        # rearrange to world (x, y, z)
        pts_world = np.stack([pts[:, 1], pts[:, 0], pts[:, 2]], axis=1)
        f = build_field(pts_world, prims, k=smooth_k)
        field_grid[iy] = f.reshape(nx, nz)

    verts_raw, faces, normals, values = marching_cubes(
        field_grid, level=0.0, spacing=(dy, dx, dz),
        gradient_direction="ascent", allow_degenerate=False)

    # world coordinates: grid axes (y=axis0, x=axis1, z=axis2)
    verts_y = verts_raw[:, 0] + y_min
    verts_x = verts_raw[:, 1] + x_min
    verts_z = verts_raw[:, 2] + z_min
    verts_world = np.stack([verts_x, verts_y, verts_z], axis=1)

    mesh = trimesh.Trimesh(vertices=verts_world, faces=faces, process=False)
    try:
        mesh.fix_normals()
    except Exception:
        pass

    verts = np.asarray(mesh.vertices, dtype=np.float32)
    faces = np.asarray(mesh.faces, dtype=np.int32)

    regions = assign_regions(verts, height_m, arms_out=(p.arms == "out"))
    landmarks = an.landmarks(p, height_m)

    bbox = (verts[:, 0].min(), verts[:, 0].max(),
            verts[:, 1].min(), verts[:, 1].max(),
            verts[:, 2].min(), verts[:, 2].max())

    elapsed = time.time() - t0

    model = HumanModel(
        preset=p.name,
        height_m=height_m,
        mesh=mesh,
        landmarks=landmarks,
        segments=segs,
        regions=regions,
        vertex_count=len(verts),
        face_count=len(faces),
        bbox=bbox,
        meta={
            "build_time_s": round(elapsed, 2),
            "spacing_m": round(spacing, 5),
            "cells": [ny, nx, nz],
            "smooth_k_m": smooth_k,
            "grid_origin": [float(x_min), float(y_min), float(z_min)],
            "point_count": int(ny * nx * nz),
        },
    )
    return model
