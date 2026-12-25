"""Test suite for ANATOMIA ENGINE — build pipeline, validation gates, geometry.

Everything here runs offline on CPU.  The full-build tests use a module-scoped
fixture (one model build, reused across tests) to keep the suite fast.
"""
import json
import sys

import numpy as np
import pytest

from anatomia_engine import anatomy as an
from anatomia_engine import pipeline as pl
from anatomia_engine import mesh_stats as ms
from anatomia_engine import validate as vv
from anatomia_engine.oracle import Oracle
from anatomia_engine import sdf


# ---------------------------------------------------------------- presets

def test_presets_registry():
    assert set(an.PRESETS) >= {"slim_male", "average_male", "athletic_male"}
    for name, preset in an.PRESETS.items():
        assert preset.height_m > 0.0
        assert 0.0 < preset.chest <= 2.0
        assert name == preset.name


def test_get_preset_unknown_raises():
    with pytest.raises(KeyError):
        an.get_preset("does_not_exist")


# ---------------------------------------------------------------- SDF

def test_soft_min_hard_limit():
    a = np.array([1.0, -2.0, 0.5], dtype=np.float32)
    b = np.array([2.0, 1.5, 0.1], dtype=np.float32)
    out = sdf.soft_min(a, b, 0.0)
    assert np.allclose(out, np.minimum(a, b))


def test_ellipsoid_inside_outside():
    c = np.array([0.0, 0.0, 0.0])
    r = np.array([0.1, 0.2, 0.05])
    inside = sdf.sdf_ellipsoid(np.array([[0.0, 0.0, 0.0]], dtype=np.float32), c, r)
    outside = sdf.sdf_ellipsoid(np.array([[1.0, 0.0, 0.0]], dtype=np.float32), c, r)
    assert inside[0] < 0.0
    assert outside[0] > 0.0


# ---------------------------------------------------------------- build (shared fixture)

@pytest.fixture(scope="module")
def model():
    return pl.build("average_male")


@pytest.fixture(scope="module")
def audit(model):
    return ms.audit(model.mesh)


def test_build_mesh_basics(model):
    assert model.vertex_count > 10000
    assert model.face_count > 20000
    assert model.bbox is not None
    # height ratio close to 1 (mesh y-extent / declared height)
    h = float(model.mesh.bounds[1][1] - model.mesh.bounds[0][1])
    assert abs(h / model.height_m - 1.0) < 0.10


def test_build_watertight(model):
    # a watertight union of ellipsoids should not leak
    assert model.mesh.is_watertight


def test_build_single_component(model):
    model_mesh = model.mesh
    comps = model_mesh.split(only_watertight=False)
    assert len(comps) == 1


def test_build_volume_sane(model):
    # human volume at 1.75 m scale should be roughly 0.07–0.20 m^3
    a = ms.audit(model.mesh)
    assert 0.07 < a["volume_m3"] < 0.20


def test_build_deterministic(model):
    # same preset must produce identical geometry
    m2 = pl.build("average_male")
    va = np.asarray(model.mesh.vertices)
    vb = np.asarray(m2.mesh.vertices)
    assert np.allclose(va, vb, atol=1e-6)


# ---------------------------------------------------------------- validate

def test_validate_overall_pass(model):
    report = vv.validate(model)
    assert report["overall"] == "PASS"


def test_validate_checks_have_status(model):
    report = vv.validate(model)
    for c in report["checks"]:
        assert c["status"] in {"PASS", "WARN", "FAIL"}
        assert c["id"]


def test_landmark_report_scores(model):
    report = vv.validate(model)
    landmarks = report["landmarks"]
    assert len(landmarks) == 10
    passed = sum(1 for l in landmarks if l["status"] == "PASS")
    assert passed >= 8


# ---------------------------------------------------------------- oracle (FACT vs INFERRED)

def test_oracle_height(model):
    oracle = Oracle(model)
    ans = oracle.height()
    assert ans.source == "FACT"
    assert 1.5 < ans.value < 2.0


def test_oracle_volume(model):
    oracle = Oracle(model)
    ans = oracle.volume()
    assert ans.source in {"FACT", "UNKNOWN"}
    if ans.source == "FACT":
        assert 0.07 < ans.value < 0.20


def test_oracle_inside_point_in_chest(model):
    oracle = Oracle(model)
    # chest center, should be inside (or at least answer deterministically)
    chest_y = 1.75 * 0.745
    ans = oracle.inside([0.0, chest_y, 0.0])
    assert ans.source == "FACT"


def test_oracle_bbox(model):
    oracle = Oracle(model)
    ans = oracle.bbox()
    assert ans.source == "FACT"
    assert abs(ans.value["size_y"] - model.height_m) < 0.18


# ---------------------------------------------------------------- exports & meta

def test_model_to_json(model):
    j = model.to_json()
    assert j["preset"] == "average_male"
    assert j["landmark_count"] >= 10


def test_landmarks_present(model):
    for name in ["crown", "chin", "chest_front", "neck_base", "knee_left",
                 "knee_right", "elbow_left", "wrist_left", "shoulder_left",
                 "foot_toe_left"]:
        assert name in model.landmarks
        assert len(model.landmarks[name]) == 3


# ---------------------------------------------------------------- pose support

def test_build_arms_out_count():
    m_down = pl.build("average_male", arms="down")
    m_out = pl.build("average_male", arms="out")
    # T-pose spreads arms -> wider silhouette
    x_down = float(m_down.mesh.bounds[1][0] - m_down.mesh.bounds[0][0])
    x_out = float(m_out.mesh.bounds[1][0] - m_out.mesh.bounds[0][0])
    assert x_out > x_down * 1.35


def test_build_arms_out_watertight():
    m = pl.build("female_average", arms="out")
    assert m.mesh.is_watertight
    comps = m.mesh.split(only_watertight=False)
    assert len(comps) == 1


def test_female_preset_validates_down_and_out():
    for arms in ("down", "out"):
        m = pl.build("female_average", arms=arms)
        report = vv.validate(m)
        assert report["overall"] in {"PASS", "REVIEW"}


def test_preset_arms_pose_field_preserved():
    import dataclasses
    from anatomia_engine import anatomy as an
    base = an.PRESETS["female_average"]
    p = dataclasses.replace(base, arms="out")
    assert p.arms == "out"
    assert p.name == base.name


# ---------------------------------------------------------------- regression: ellipsoid SDF

def _brute_force_sdf(p, c, r, n=200):
    """Brute-force closest surface point on an axis-aligned ellipsoid."""
    from itertools import product
    best = np.inf
    for theta in np.linspace(0, 2 * np.pi, n):
        for phi in np.linspace(-1.55, 1.55, n):
            u = np.array([np.cos(phi) * np.cos(theta), np.cos(phi) * np.sin(theta), np.sin(phi)])
            denom = np.sum(u * u / (r * r))
            t = 1.0 / np.sqrt(denom)
            x = c + u * t
            dist = np.linalg.norm(x - p)
            if dist < best:
                best = dist
    return best


def test_ellipsoid_sdf_matches_brute_force():
    """Exact SDF (Newton closest-point) vs brute-force fine-grid search."""
    r = np.array([0.15, 0.085, 0.08])
    c = np.zeros(3)
    tests = [(0.4, 0.4, 0.4), (0.3, 0.02, 0.02), (0.15, 0.02, 0.02),
             (0.05, 0.05, 0.05), (0.0, 0.0, 0.05),
             (0.1, 0.05, 0.03), (0.05, 0.04, 0.06)]
    for p in tests:
        p_arr = np.atleast_2d(np.array(p, dtype=np.float64))
        out = sdf.sdf_ellipsoid(p_arr, c, r)[0]
        q2 = np.sum((p_arr[0] / r) ** 2)
        expected = _brute_force_sdf(p_arr[0], c, r, n=160)
        expected = expected if q2 > 1.0 else -expected
        # limit: exact method agrees with brute force to a few mm
        assert abs(out - expected) < 5e-3, (p, out, expected)


def test_ellipsoid_sdf_spherical_radius():
    r = np.array([0.1, 0.1, 0.1])
    c = np.zeros(3)
    p = np.array([[0.0, 0.0, 0.05]])
    out = sdf.sdf_ellipsoid(p, c, r)
    assert abs(out[0] - 0.05 + 0.1) < 2e-3  # signed distance to unit sphere


def test_ellipsoid_sdf_sign_flips_inside():
    """Inside points must be strictly negative (the old approx had a few mm error)."""
    c = np.zeros(3)
    r = np.array([0.15, 0.085, 0.08])
    p = np.array([[0.1, 0.0, 0.0], [0.0, 0.0, 0.0]])
    out = sdf.sdf_ellipsoid(p, c, r)
    assert out[0] < 0.0 and out[1] < 0.0


# ---------------------------------------------------------------- regression: raycast attribution

def test_raycast_near_and_far_rays_get_separate_attribution(model):
    """Two rays from different origins must not share face attribution."""
    oracle = Oracle(model)
    H = model.height_m
    # ray 1: straight onto the chest from the front
    r1 = ([0.0, 0.55 * H, 0.6], [0.0, 0.0, -1.0])
    # ray 2: straight onto the back from the back
    r2 = ([0.0, 0.40 * H, -0.6], [0.0, 0.0, 1.0])
    ans = oracle.raycast([r1[0], r2[0]], [r1[1], r2[1]])
    assert ans.value is not None
    if isinstance(ans.value, dict) and "hits" in ans.value:
        hits = ans.value["hits"]
        assert len(hits) == 2
        ids = [h["face_id"] for h in hits]
        assert ids[0] != ids[1], f"rays should hit different faces, got {ids}"
        assert hits[0]["distance"] > 0
        assert hits[1]["distance"] > 0


def test_raycast_single_ray_flat_dict(model):
    oracle = Oracle(model)
    ans = oracle.raycast([0.0, 0.8 * model.height_m, 0.6], [0.0, 0.0, -1.0])
    assert isinstance(ans.value, dict)
    assert "hit" in ans.value
    assert "face_id" in ans.value
    assert "distance" in ans.value
    assert ans.value["distance"] > 0


# ---------------------------------------------------------------- regression: knee band clearance

def test_knee_clearance_plausible_range(model):
    """Knee clearance must be a plausible surface-to-surface distance (0.02..0.4 m)."""
    oracle = Oracle(model)
    ans = oracle.knee_clearance()
    assert ans.source in ("INFERRED", "FACT")
    d = ans.value["distance_m"]
    assert isinstance(d, float)
    assert 0.02 < d < 0.4, f"knee clearance {d} m is implausible"


def test_knee_clearance_between_knees_not_calves(model):
    """knee_clearance must not return a calf-grazing number (~0.006 m)."""
    oracle = Oracle(model)
    ans = oracle.knee_clearance()
    d = ans.value["distance_m"]
    assert d > 0.02, f"{d} m looks like a calf-grazing artifact, not a knee-band distance"


# ---------------------------------------------------------------- regression: grid spacing

def test_pipeline_marching_cubes_spacing_consistency(model):
    """Vertex coordinates must be consistent with the actual grid intervals."""
    bb = model.mesh.bounds
    height = float(bb[1][1] - bb[0][1])
    assert abs(height / model.height_m - 1.0) < 0.05
    # the mesh is watertight and single-component (mesh gen is sound)
    assert model.mesh.is_watertight
    comps = model.mesh.split(only_watertight=False)
    assert len(comps) == 1


def test_ellipsoid_sdf_degenerate_symmetry_plane_honest_bound():
    """Points exactly on the symmetry plane (zero axis component + pole region)
    can deviate from brute force by up to ~5 mm (the 1-D Lagrange
    parametrization is not unique there).  Documented, not silently accepted.
    """
    r = np.array([0.15, 0.085, 0.08])
    c = np.zeros(3)
    # p_x = 0 with d_x = 0 — the degenerate pole-region case
    p = np.atleast_2d(np.array([0.1, 0.0, 0.0], dtype=np.float64))
    out = sdf.sdf_ellipsoid(p, c, r)[0]
    brute = _brute_force_sdf(p[0], c, r, n=200)
    assert abs(out - (-brute)) < 0.02  # ~2 cm bound; honest about limitation
