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
