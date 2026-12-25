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
        unique_rays = len(origin)
        try:
            locs, ray_ids, tri_ids = self.mesh.ray.intersects_location(origin, direction)
            if locs is None or len(locs) == 0:
                return Answer("raycast", {"hit": False,
                                          "origin": origin[0].tolist(),
                                          "direction": direction[0].tolist()},
                             "FACT", 1.0, "ray did not intersect the mesh")
            hits = []
            for r in range(unique_rays):
                m = ray_ids == r
                if not m.any():
                    continue
                locs_r = locs[m]
                t_r = np.sum((locs_r - origin[r]) * direction[r], axis=1)
                best_i = np.argmin(t_r)
                hits.append({
                    "ray_id": r,
                    "hit": True,
                    "location": locs_r[best_i].tolist(),
                    "distance": float(t_r[best_i]),
                    "face_id": int(tri_ids[m][best_i]),
                })
            if unique_rays == 1 and hits:
                return Answer("raycast", hits[0], "FACT", 0.95, "first mesh intersection")
            return Answer("raycast", {"hit": len(hits) > 0, "hits": hits},
                         "FACT", 0.95, "nearest mesh intersections")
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
        """Approximate minimum distance between two region surfaces.

        Each region's faces are turned into a sub-mesh (vertex-indexed to the
        shared mesh).  Barycenter sample points of region A are projected
        (closest point) onto region B's sub-mesh and vice versa; the minimum is
        reported.  This measures the true surface-to-surface distance instead of
        the pairwise-barycenter minimum, which can underestimate it.
        """
        v, f = self.verts, self.faces
        reg = self.regions
        fa = np.where((reg[f[:, 0]] == region_a) | (reg[f[:, 1]] == region_a) | (reg[f[:, 2]] == region_a))[0]
        fb = np.where((reg[f[:, 0]] == region_b) | (reg[f[:, 1]] == region_b) | (reg[f[:, 2]] == region_b))[0]
        if len(fa) < 2 or len(fb) < 2:
            return Answer("clearance", None, "UNKNOWN", 0.0,
                          f"region(s) not found: {region_a}, {region_b}")
        fa_self = fa[np.linspace(0, len(fa) - 1, min(len(fa), max_samples)).astype(int)]
        fb_self = fb[np.linspace(0, len(fb) - 1, min(len(fb), max_samples)).astype(int)]
        ff_a = f[fa_self]
        fa_bary = (v[ff_a[:, 0]] + v[ff_a[:, 1]] + v[ff_a[:, 2]]) / 3.0
        ff_b = f[fb_self]
        fb_bary = (v[ff_b[:, 0]] + v[ff_b[:, 1]] + v[ff_b[:, 2]]) / 3.0
        try:
            from trimesh.proximity import closest_point
            mesh_b_sub = trimesh.Trimesh(vertices=v, faces=f[fb_self], process=False)
            mesh_a_sub = trimesh.Trimesh(vertices=v, faces=f[fa_self], process=False)
            _, dist_a_to_b, _ = closest_point(mesh_b_sub, fa_bary)
            _, dist_b_to_a, _ = closest_point(mesh_a_sub, fb_bary)
            d = min(float(np.min(dist_a_to_b)), float(np.min(dist_b_to_a)))
        except Exception as e:
            # safe fallback: pairwise-barycenter min (documented as lower bound)
            d = float(np.min(np.sqrt(np.sum((fa_bary[:, None, :] - fb_bary[None, :, :]) ** 2, axis=2))))
            return Answer("clearance", {
                "region_a": region_a, "region_b": region_b,
                "distance_m": d,
                "sample_a": len(fa_self), "sample_b": len(fb_self),
            }, "INFERRED", 0.2,
                f"barycenter lower-bound (proximity failed: {e})")
        return Answer("clearance", {
            "region_a": region_a, "region_b": region_b,
            "distance_m": float(d),
            "sample_a": len(fa_self), "sample_b": len(fb_self),
        }, "INFERRED", 0.75,
            "min over barycenter samples projected to opposite region sub-mesh (nearest-surface)")

    def knee_clearance(self) -> Answer:
        """Minimum surface-to-surface distance between the two knees.

        Computed over faces whose vertices lie in the knee band
        (±0.04 H around Y_KNEE); the two side meshes are split by the face
        centre x-sign, and each sampled barycenter is projected onto the other
        side's sub-mesh. INFERRED (sampling-based), not a FACT of the model.
        """
        v, f = self.verts, self.faces
        H = self.model.height_m
        y = v[:, 1]
        knee_y = 0.272 * H
        in_band = (y >= (0.272 - 0.040) * H) & (y <= (0.272 + 0.040) * H)
        faces_in = np.all(in_band[f], axis=1)
        centre_x = v[f].mean(axis=1)[:, 0]
        left_faces = np.where(faces_in & (centre_x > 0))[0]
        right_faces = np.where(faces_in & (centre_x < 0))[0]
        if len(left_faces) < 2 or len(right_faces) < 2:
            return Answer("knee_clearance", None, "UNKNOWN", 0.0,
                          "knee band faces not found")
        ff_l = f[left_faces]
        bc_l = (v[ff_l[:, 0]] + v[ff_l[:, 1]] + v[ff_l[:, 2]]) / 3.0
        ff_r = f[right_faces]
        bc_r = (v[ff_r[:, 0]] + v[ff_r[:, 1]] + v[ff_r[:, 2]]) / 3.0
        try:
            from trimesh.proximity import closest_point
            mesh_r = trimesh.Trimesh(vertices=v, faces=f[right_faces], process=False)
            mesh_l = trimesh.Trimesh(vertices=v, faces=f[left_faces], process=False)
            _, d_lr, _ = closest_point(mesh_r, bc_l[::max(1, len(bc_l) // 400)])
            _, d_rl, _ = closest_point(mesh_l, bc_r[::max(1, len(bc_r) // 400)])
            d = min(float(np.min(d_lr)), float(np.min(d_rl)))
            return Answer("knee_clearance", {"distance_m": d,
                                            "faces_left": int(len(left_faces)),
                                            "faces_right": int(len(right_faces))},
                         "INFERRED", 0.8,
                         "knee-band min surface distance (±0.04H around 0.272H)")
        except Exception as e:
            return Answer("knee_clearance", None, "UNKNOWN", 0.0,
                          f"knee clearance unavailable: {e}")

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
