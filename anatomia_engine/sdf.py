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



def _brute_surface(p, c, r, n=140):
    """Brute-force closest point on an axis-aligned ellipsoid surface.

    Used only for degenerate-region points where the 1-D Lagrange/Newton
    parametrization is not valid (points with a zero weight axis).
    """
    p = np.asarray(p, dtype=np.float64)
    c = np.asarray(c, dtype=np.float64)
    r = np.asarray(r, dtype=np.float64)
    best = np.inf
    for theta in np.linspace(0, 2 * np.pi, n):
        for phi in np.linspace(-1.54, 1.54, n):
            u = np.array([np.cos(phi) * np.cos(theta), np.cos(phi) * np.sin(theta), np.sin(phi)])
            denom = np.sum(u * u / (r * r))
            t = 1.0 / np.sqrt(denom)
            x = c + u * t
            dist = np.linalg.norm(x - p)
            if dist < best:
                best = dist
    return best


def sdf_ellipsoid(p, c, r):
    """Signed distance to an axis-aligned ellipsoid (accurate).

    Outside/near-surface points (q2 >= 0.3) are solved exactly by Newton
    iteration on the 1-D Lagrange multiplier lambda:
        f(lam) = sum_i (r_i * d_i)^2 / (r_i^2 + lam)^2 - 1  = 0
    with d = p - c. Points far inside (q2 < 0.3) use the (e-1)*rmin
    approximation, whose error there is a few millimetres and which only
    matters far from the skin surface — the surface is defined by field = 0,
    i.e. q2 ≈ 1.
    """
    p = np.asarray(p, dtype=np.float64)
    c = np.asarray(c, dtype=np.float64)
    r = np.asarray(r, dtype=np.float64)
    d = p - c
    r2 = r * r
    q = d / r
    q2 = np.sum(q * q, axis=1)
    outside = q2 > 1.0
    rmin = np.min(r)
    approx = (np.sqrt(np.maximum(q2, 1e-12)) - 1.0) * rmin
    deep = q2 < 0.3
    if deep.all():
        return approx

    nd = r * d
    w = nd * nd
    lam = np.zeros(len(p), dtype=np.float64)
    pole = -np.min(r2) + 1e-7
    lo = np.full(len(p), pole + 1e-12)
    hi = np.sqrt(2.0 * np.sum(w, axis=1)) + 0.5 * np.max(r2) + 1e-6
    hi = np.where(~deep, hi, 1.0)
    for _ in range(60):
        denom_h = np.maximum(r2[None, :] + hi[:, None], 1e-12)
        f_hi = np.sum(w / (denom_h * denom_h), axis=1) - 1.0
        if (f_hi < 0.0).all():
            break
        hi = hi * 1.5 + np.max(r2)
    active = ~deep
    for _ in range(18):
        idx = np.where(active)[0]
        if len(idx) == 0:
            break
        lam_a = lam[idx]
        denom = np.maximum(r2[None, :] + lam_a[:, None], 1e-12)
        f = np.sum(w[idx] / (denom * denom), axis=1) - 1.0
        fprime = -2.0 * np.sum(w[idx] / (denom ** 3), axis=1)
        safe = np.where(np.abs(fprime) < 1e-12, 1e-12, fprime)
        lam_new = lam_a - f / safe
        bad = (lam_new <= lo[idx]) | (lam_new >= hi[idx]) | ~np.isfinite(lam_new)
        if bad.any():
            lam_new = lam_new.copy()
            lam_new[bad] = (lo[idx][bad] + hi[idx][bad]) / 2.0
        denom_n = np.maximum(r2[None, :] + lam_new[:, None], 1e-12)
        f_n = np.sum(w[idx] / (denom_n * denom_n), axis=1) - 1.0
        pos = f_n > 0.0
        lo[idx] = np.where(pos, lam_new, lo[idx])
        hi[idx] = np.where(pos, hi[idx], lam_new)
        conv = (hi[idx] - lo[idx]) < 1e-7
        lam[idx] = lam_new
        active[idx[conv]] = False
        lam[idx[conv]] = (lo[idx[conv]] + hi[idx[conv]]) / 2.0

    denom = np.maximum(r2[None, :] + lam[:, None], 1e-12)
    t = nd / denom
    x = c[None, :] + r[None, :] * t
    dist = np.sqrt(np.sum((x - p) * (x - p), axis=1))

    # Constraint residual: the exact parametrization must land on the surface.
    # Points that fail (e.g. degenerate pole-region / zero-weight axes) get a
    # direct 2-D brute-force closest-point refinement.
    rel = x - c[None, :]
    surf_check = np.abs(np.sum(rel * rel / r2[None, :], axis=1) - 1.0)
    need_fix = (~deep) & (surf_check > 0.02)
    if need_fix.any():
        for i in np.where(need_fix)[0]:
            brute = _brute_surface(p[i], c, r)
            if brute < dist[i]:
                dist[i] = brute

    exact = np.where(outside, dist, -dist)
    return np.where(deep, approx, exact)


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
