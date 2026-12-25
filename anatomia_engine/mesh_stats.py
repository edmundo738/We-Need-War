"""Geometry audit of a mesh: counts, degenerate faces, orientation, connectivity.

These are numeric FACTS of the built surface; they are not aesthetic judgements.
"""
import numpy as np
import trimesh
from typing import Dict, List, Tuple


def face_areas(mesh: trimesh.Trimesh) -> np.ndarray:
    return np.asarray(mesh.area_faces, dtype=float)


def degenerate_faces(mesh: trimesh.Trimesh, eps: float = 1e-10) -> int:
    areas = face_areas(mesh)
    return int(np.sum(areas < eps))


def boundary_edges(mesh: trimesh.Trimesh) -> Tuple[int, int]:
    """Return (boundary_edge_count, total_edge_count). Boundary edges = edges
    used by fewer than 2 faces (open boundaries)."""
    edges = np.asarray(mesh.edges_sorted)
    if edges.size == 0:
        return 0, 0
    _, counts = np.unique(edges, axis=0, return_counts=True)
    boundary = int(np.sum(counts == 1))
    return boundary, len(counts)


def edges_count(mesh: trimesh.Trimesh) -> int:
    return len(mesh.edges_sorted)


def winding_consistent(mesh: trimesh.Trimesh) -> bool:
    try:
        return bool(mesh.is_winding_consistent)
    except Exception:
        return False


def watertight(mesh: trimesh.Trimesh) -> bool:
    try:
        return bool(mesh.is_watertight)
    except Exception:
        return False


def components(mesh: trimesh.Trimesh) -> Tuple[int, List[int]]:
    """Connected components of the face mesh."""
    try:
        comps = mesh.split(only_watertight=False)
        return len(comps), list(range(len(comps)))
    except Exception:
        return 1, [0]


def signed_volume(mesh: trimesh.Trimesh) -> float:
    """Divergence-theorem volume. Requires consistent winding; boundary means it
    closes over the origin plane poorly. Use watertight mesh."""
    v = mesh.vertices
    f = mesh.faces
    va = v[f[:, 0]]
    vb = v[f[:, 1]]
    vc = v[f[:, 2]]
    scalar = np.sum(va * np.cross(vb, vc), axis=1)
    return float(np.sum(scalar) / 6.0)


def world_volume(mesh: trimesh.Trimesh) -> float:
    """Absolute signed volume from divergence theorem; falls back to trimesh."""
    try:
        s = signed_volume(mesh)
        if abs(s) > 1e-9:
            return abs(s)
    except Exception:
        pass
    try:
        return abs(float(mesh.volume))
    except Exception:
        return float("nan")


def surface_area(mesh: trimesh.Trimesh) -> float:
    return float(np.sum(face_areas(mesh)))


def face_normal_consistency(mesh: trimesh.Trimesh) -> Dict[str, float]:
    """Angular deviation between adjacent face normals (over shared edges)."""
    try:
        n = np.asarray(mesh.face_normals, dtype=float)
        ne = np.asarray(mesh.neighbors_face, dtype=int)
        # sample: check random pairs of faces sharing an edge
        dev = []
        for i in range(0, len(n), max(1, len(n) // 200)):
            for j in ne[i]:
                if j < 0:
                    continue
                cos = np.dot(n[i], n[int(j)])
                dev.append(float(np.degrees(np.arccos(np.clip(cos, -1.0, 1.0)))))
        dev = np.array(dev) if dev else np.array([0.0])
        return {
            "mean_deg": float(np.mean(dev)),
            "max_deg": float(np.max(dev)),
            "p95_deg": float(np.percentile(dev, 95)),
        }
    except Exception:
        return {"mean_deg": float("nan"), "max_deg": float("nan"), "p95_deg": float("nan")}


def volume_and_area(mesh: trimesh.Trimesh) -> Dict[str, float]:
    return {
        "volume_m3": world_volume(mesh),
        "surface_area_m2": surface_area(mesh),
    }


def audit(mesh: trimesh.Trimesh) -> Dict:
    bdry, total_edges = boundary_edges(mesh)
    comps, _ = components(mesh)
    return {
        "vertices": int(mesh.vertices.shape[0]),
        "faces": int(mesh.faces.shape[0]),
        "edges": total_edges,
        "boundary_edges": bdry,
        "boundary_fraction": float(bdry) / max(total_edges, 1),
        "degenerate_faces": degenerate_faces(mesh),
        "winding_consistent": winding_consistent(mesh),
        "watertight": watertight(mesh),
        "components": comps,
        **volume_and_area(mesh),
        **face_normal_consistency(mesh),
    }
