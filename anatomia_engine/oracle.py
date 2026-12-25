"""The Geometry Oracle — the system's primary machine-usable interface.

Every answer is a measured FACT (direct from the mesh/field), an INFERRED
estimate (model-based, labeled), or UNKNOWN (not available).  Nothing is
invented.  Agents must consume these results, never their own estimates.
"""
import numpy as np
import trimesh
from dataclasses import dataclass
from typing import Dict, Optional


@dataclass
class Answer:
    query: str
    value: object
    source: str           # FACT / INFERRED / UNKNOWN
    confidence: float     # 0..1
    note: str = ""

    def to_dict(self):
        return {"query": self.query, "value": self.value, "source": self.source,
                "confidence": round(float(self.confidence), 3), "note": self.note}


class Oracle:
    def __init__(self, model):
        self.model = model
        self.mesh = model.mesh
        self.regions = model.regions
        self.verts = np.asarray(model.mesh.vertices, dtype=np.float64)
        self.faces = np.asarray(model.mesh.faces, dtype=np.int64)

    # ---------- measurement ----------

    def height(self) -> Answer:
        h = float(self.verts[:, 1].max() - self.verts[:, 1].min())
        return Answer("height", h, "FACT", 1.0, "mesh bounding box, y-extent")

    def bbox(self) -> Answer:
        bb = self.mesh.bounds
        size = bb[1] - bb[0]
        return Answer("bounding_box", {
            "min": bb[0].tolist(), "max": bb[1].tolist(),
            "size_x": float(size[0]), "size_y": float(size[1]), "size_z": float(size[2]),
        }, "FACT", 1.0, "mesh bounding box")

    def surface_area(self) -> Answer:
        return Answer("surface_area", float(np.sum(self.mesh.area_faces)),
                      "FACT", 1.0, "sum of triangle areas")

    def volume(self) -> Answer:
        from .mesh_stats import world_volume
        v = world_volume(self.mesh)
        if v is None or np.isnan(v):
            return Answer("volume", None, "UNKNOWN", 0.0, "mesh not watertight enough to volume")
        return Answer("volume", v, "FACT", 1.0, "absolute signed volume via divergence theorem")

    def centroid(self) -> Answer:
        return Answer("centroid", self.mesh.centroid.tolist(), "FACT", 1.0,
                      "center of mass approximation (uniform density)")

    def inside(self, point) -> Answer:
        pt = np.asarray(point, dtype=np.float64).ravel()
        try:
            res = self.mesh.ray.contains_points(np.atleast_2d(pt))
            return Answer("inside", bool(res[0]), "FACT", 0.95, "ray-based parity test")
        except Exception as e:
            return Answer("inside", None, "UNKNOWN", 0.0, f"inside test unavailable: {e}")

    def surface_distance(self, point) -> Answer:
        pt = np.asarray(point, dtype=np.float64).ravel()
        try:
            locs, dists, _ = self.mesh.nearest.on_surface(np.atleast_2d(pt))
            return Answer("surface_distance", {
                "distance_m": float(dists[0]),
                "nearest_point": locs[0].tolist(),
            }, "FACT", 0.95, "distance to nearest surface point")
        except Exception as e:
            return Answer("surface_distance", None, "UNKNOWN", 0.0, f"nearest unavailable: {e}")

    def raycast(self, origin, direction) -> Answer:
        origin = np.atleast_2d(np.asarray(origin, dtype=np.float64))
        direction = np.atleast_2d(np.asarray(direction, dtype=np.float64))
        direction = direction / np.linalg.norm(direction, axis=1, keepdims=True)
        try:
            locs, ray_ids, tri_ids = self.mesh.ray.intersects_location(origin, direction)
            if locs is None or len(locs) == 0:
                return Answer("raycast", {"hit": False,
                                          "origin": origin[0].tolist(),
                                          "direction": direction[0].tolist()},
                             "FACT", 1.0, "ray did not intersect the mesh")
            t = np.sum((locs - origin[ray_ids]) * direction[ray_ids], axis=1)
            best = ray_ids[np.argmin(t)]
            best_loc = locs[np.where(ray_ids == best)[0][0]]
            best_t = t[np.where(ray_ids == best)[0][0]]
            return Answer("raycast", {
                "hit": True,
                "location": best_loc.tolist(),
                "distance": float(best_t),
                "face_id": int(tri_ids[0]) if len(tri_ids) else None,
            }, "FACT", 0.95, "first mesh intersection")
        except Exception as e:
            return Answer("raycast", None, "UNKNOWN", 0.0, f"raycast unavailable: {e}")

    def distance(self, landmark_a: str, landmark_b: str) -> Answer:
        a = self.model.landmarks.get(landmark_a)
        b = self.model.landmarks.get(landmark_b)
        if a is None or b is None:
            return Answer("distance", None, "UNKNOWN", 0.0, f"landmarks not found: {landmark_a}, {landmark_b}")
        d = float(np.linalg.norm(np.array(a, dtype=float) - np.array(b, dtype=float)))
        return Answer("distance", d, "FACT", 1.0,
                      "euclidean distance between analytic landmark positions")

    def distance_surface(self, landmark_a: str, landmark_b: str) -> Answer:
        a = self.model.landmarks.get(landmark_a)
        b = self.model.landmarks.get(landmark_b)
        if a is None or b is None:
            return Answer("distance_surface", None, "UNKNOWN", 0.0, "landmark not found")
        pts = np.atleast_2d(np.array([a, b], dtype=np.float64))
        try:
            locs, _, _ = self.mesh.nearest.on_surface(pts)
            d = float(np.linalg.norm(locs[0] - locs[1]))
            return Answer("distance_surface", d, "FACT", 0.9,
                          "distance between nearest surface points to two landmarks")
        except Exception as e:
            return Answer("distance_surface", None, "UNKNOWN", 0.0, f"surface query unavailable: {e}")

    def landmark_report(self, name: str) -> Answer:
        lm = self.model.landmarks.get(name)
        if lm is None:
            return Answer("landmark", None, "UNKNOWN", 0.0, f"landmark '{name}' not in model")
        pt = np.array(lm, dtype=np.float64).ravel()
        rec = {"landmark": name, "position": lm, "height_m": float(pt[1])}
        try:
            locs, dists, _ = self.mesh.nearest.on_surface(np.atleast_2d(pt))
            rec["distance_to_mesh_m"] = float(dists[0])
            rec["within_0_02m"] = bool(dists[0] < 0.02)
        except Exception:
            rec["distance_to_mesh_m"] = None
        return Answer("landmark", rec, "FACT", 0.95,
                      "analytic position + measured surface distance")

    def region_volume(self, region: str) -> Answer:
        mask = self.regions == region
        frac = float(np.sum(mask)) / len(mask)
        if np.sum(mask) < 4:
            return Answer("region_volume", None, "UNKNOWN", 0.0,
                          f"region '{region}' has too few vertices")
        from .mesh_stats import world_volume
        total = world_volume(self.mesh)
        return Answer("region_volume", {
            "region": region, "vertex_fraction": frac,
            "volume_proxy_m3": float(total) * frac,
        }, "INFERRED", 0.3,
            "proxy = total volume x vertex fraction of region (approximate)")

    def clearance(self, region_a: str, region_b: str, max_samples: int = 250) -> Answer:
        v, f = self.verts, self.faces
        bary = (v[f[:, 0]] + v[f[:, 1]] + v[f[:, 2]]) / 3.0
        mask = np.ones(len(f), dtype=bool)
        reg = self.regions
        fa = np.where((reg[f[:, 0]] == region_a) | (reg[f[:, 1]] == region_a) | (reg[f[:, 2]] == region_a))[0]
        fb = np.where((reg[f[:, 0]] == region_b) | (reg[f[:, 1]] == region_b) | (reg[f[:, 2]] == region_b))[0]
        if len(fa) < 2 or len(fb) < 2:
            return Answer("clearance", None, "UNKNOWN", 0.0,
                          f"region(s) not found: {region_a}, {region_b}")
        fa = fa[np.linspace(0, len(fa) - 1, min(len(fa), max_samples)).astype(int)]
        fb = fb[np.linspace(0, len(fb) - 1, min(len(fb), max_samples)).astype(int)]
        d = np.sqrt(np.sum((bary[fa, None, :] - bary[None, fb, :]) ** 2, axis=2))
        return Answer("clearance", {
            "region_a": region_a, "region_b": region_b,
            "distance_m": float(np.min(d)),
            "sample_a": len(fa), "sample_b": len(fb),
        }, "INFERRED", 0.55,
            "barycenter-sampling minimum distance (approximate)")

    def knee_clearance(self) -> Answer:
        return self.clearance("left_leg", "right_leg")

    def sphere_distance(self, center, radius) -> Answer:
        pt = np.asarray(center, dtype=np.float64).ravel()
        try:
            locs, dists, _ = self.mesh.nearest.on_surface(np.atleast_2d(pt))
            d = float(dists[0])
            return Answer("sphere_distance", {
                "sphere_distance_m": d,
                "required_m": float(radius),
                "enough_clearance": bool(d >= radius),
            }, "FACT", 0.9, "distance from point to nearest surface")
        except Exception as e:
            return Answer("sphere_distance", None, "UNKNOWN", 0.0, f"nearest unavailable: {e}")

    def region_extent(self, region: str) -> Answer:
        mask = self.regions == region
        if np.sum(mask) < 2:
            return Answer("region_extent", None, "UNKNOWN", 0.0, f"region '{region}' not found")
        pts = self.verts[mask]
        size = pts.max(axis=0) - pts.min(axis=0)
        return Answer("region_extent", {
            "region": region,
            "center": [float(x) for x in pts.mean(axis=0)],
            "extent_x": float(size[0]), "extent_y": float(size[1]), "extent_z": float(size[2]),
            "vertex_count": int(np.sum(mask)),
        }, "FACT", 0.95, "mesh region extent")

    def summary(self) -> Dict:
        return {
            "height": self.height().to_dict(),
            "bbox": self.bbox().to_dict(),
            "surface_area": self.surface_area().to_dict(),
            "volume": self.volume().to_dict(),
            "knee_clearance": self.knee_clearance().to_dict(),
        }
