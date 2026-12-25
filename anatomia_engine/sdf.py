"""Signed distance field primitives and smooth unions (vectorized, CPU-first).

The body is a single smooth-union (polynomial soft-min) of analytic SDF
primitives, guaranteeing a continuous surface with no seams.
"""
import numpy as np


def soft_min(a, b, k):
    """Polynomial smooth minimum. k in meters (0 => hard min)."""
    if k <= 0.0:
        return np.minimum(a, b)
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0.0, 1.0)
    return (1.0 - h) * b + h * a - k * h * (1.0 - h)


def sdf_ellipsoid(p, c, r):
    q = (p - c) / r
    q2 = np.sum(q * q, axis=1)
    e = np.sqrt(np.maximum(q2, 1e-12))
    rmin = np.min(r)
    return (e - 1.0) * rmin


def sdf_box(p, c, half, radius):
    q = np.abs(p - c) - (half - radius)
    return np.sqrt(np.sum(np.maximum(q, 0.0) ** 2, axis=1)) + np.minimum(np.max(q, axis=1), 0.0) - radius


def sdf_capsule(p, a, b, r0, r1, bulge=0.0, bulge_t=0.0, bulge_width=0.2):
    """Tapered circular-section capsule SDF, with an optional radius bump."""
    a = np.asarray(a, dtype=np.float32)
    b = np.asarray(b, dtype=np.float32)
    seg = b - a
    L2 = float(np.dot(seg, seg))
    if L2 < 1e-12:
        return np.sqrt(np.sum((p - a) ** 2, axis=1)) - r0
    q = p - a
    t = np.clip(np.sum(q * seg, axis=1) / L2, 0.0, 1.0)
    axis_p = a + t[:, None] * seg
    delta = p - axis_p
    proj = np.sqrt(np.sum(delta * delta, axis=1))
    r_t = r0 + (r1 - r0) * t
    if bulge != 0.0:
        bump = bulge * np.exp(-((t - bulge_t) / bulge_width) ** 2)
        r_t = r_t + bump
    interior = (t > 0.0) & (t < 1.0)
    d = np.where(interior, proj - r_t, 0.0)
    cap_a = (t == 0.0)
    cap_b = (t == 1.0)
    d_a = np.sqrt(np.sum((p - a) ** 2, axis=1)) - r0
    d_b = np.sqrt(np.sum((p - b) ** 2, axis=1)) - r1
    d = np.where(cap_a, d_a, d)
    d = np.where(cap_b, d_b, d)
    return d


def sdf_sphere(p, c, r):
    return np.sqrt(np.sum((p - np.asarray(c, dtype=np.float32)) ** 2, axis=1)) - r


def eval_primitive(p, kind, params):
    if kind == "ellipsoid":
        c = np.asarray(params["center"], dtype=np.float32)
        r = np.asarray([params["radii"][0], params["radii"][1], params["radii"][2]], dtype=np.float32)
        return sdf_ellipsoid(p, c, r)
    elif kind == "tapered_capsule":
        a = np.asarray(params["a"], dtype=np.float32)
        b = np.asarray(params["b"], dtype=np.float32)
        return sdf_capsule(p, a, b, params["r0"], params["r1"],
                           params.get("bulge", 0.0), params.get("bulge_t", 0.0),
                           params.get("bulge_width", 0.2))
    elif kind == "box":
        c = np.asarray(params["center"], dtype=np.float32)
        half = np.asarray(params["half"], dtype=np.float32)
        return sdf_box(p, c, half, params.get("radius", 0.0))
    elif kind == "sphere":
        return sdf_sphere(p, params["center"], params["radius"])
    else:
        raise ValueError(f"unknown primitive kind: {kind}")


def build_field(points, primitives, k=0.018):
    """Smooth-union SDF over a point cloud (float32)."""
    if len(primitives) == 0:
        raise ValueError("build_field requires at least one primitive")
    root = eval_primitive(points, primitives[0]["kind"], primitives[0])
    for prim in primitives[1:]:
        d = eval_primitive(points, prim["kind"], prim)
        root = soft_min(root, d, k)
    return root


def smooth_union(values, k=0.018):
    root = np.asarray(values[0], dtype=np.float32)
    for v in values[1:]:
        root = soft_min(root, np.asarray(v, dtype=np.float32), k)
    return root
