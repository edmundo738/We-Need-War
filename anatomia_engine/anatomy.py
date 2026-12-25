"""Anatomical knowledge system.

Holds proportion references (fractions of total height), anthropometric
landmarks and the body presets.  All values are in units of total height
(H) unless noted; they are then scaled to meters by the preset height.

FACT / INFERRED / UNKNOWN discipline:
  * PROPORTION values come from standard anthropometric references
    (INFERRED: they are approximations of measured human proportions).
  * LANDMARK coordinates are computed analytically from the preset (FACT of
    the model, NOT of physical humans) and validated against the built mesh.
"""

from dataclasses import dataclass, field, replace
from typing import Dict, List, Tuple
import math

# Adult-male-average proportion references (fraction of total height).
# Anthropometric approximations; see docs/AUDIT.md for the class.
Y_CROWN   = 1.000
Y_CHIN    = 0.868
Y_NECK    = 0.805
Y_SHOULDER= 0.800
Y_CHEST   = 0.745
Y_NAVEL   = 0.545
Y_HIP     = 0.475
Y_CROTCH  = 0.430
Y_KNEE    = 0.272
Y_ANKLE   = 0.068

# Half-widths (fractions of H). Average male reference:
HEAD_R_X   = 0.046
HEAD_R_Z   = 0.052
HEAD_R_Y   = 0.066
NECK_R     = 0.033
SHOULDER_HALF_W = 0.126     # total shoulder (acromial) width = 0.252*H
CHEST_R_X  = 0.110
CHEST_R_Z  = 0.096
WAIST_R_X  = 0.086
WAIST_R_Z  = 0.066
PELVIS_R_X = 0.103
PELVIS_R_Z = 0.080
DELT_R     = 0.052

# Radii of limbs (fractions of H, at average male, 1.75m scale).
ARM_UPPER_TOP = 0.028
ARM_UPPER_BOT = 0.021
ARM_FOREARM_TOP = 0.024
ARM_FOREARM_BOT = 0.019
HAND_TOP = 0.034
HAND_BOT = 0.021
THIGH_TOP = 0.046
THIGH_BOT = 0.040
CALF_TOP = 0.031
CALF_MID = 0.028
CALF_BOT = 0.022
KNEE_R = 0.031
ELBOW_R = 0.026
ANKLE_R = 0.026
FOOT_HALF_X = 0.042
FOOT_HALF_Y = 0.022
FOOT_HALF_Z = 0.078
FOOT_CENTER_Z = 0.022

# Arm layout (fractions of H). Shoulder-line lateral positions.
SHOULDER_X_FRAC = 0.115        # deltoid center lateral x
ELBOW_X_FRAC = 0.128
WRIST_X_FRAC = 0.136
HAND_X_FRAC = 0.142
ELBOW_Y_FRAC = 0.643
WRIST_Y_FRAC = 0.513
HAND_TIP_Y_FRAC = 0.355
ARM_CHEST_DEPTH = 0.010

# Leg layout (fractions of H)
HIP_X_FRAC = 0.072
KNEE_X_FRAC = 0.080
ANKLE_X_FRAC = 0.062

# Torso profile spine levels: (y_frac, x_radius_frac, z_radius_frac)
# Half-height of each ellipsoid is implicit in the profile spacing.
TORSO_PROFILE = [
    (0.940, 0.052, 0.056),   # head/shoulder transition (neck-shoulder)
    (0.798, 0.121, 0.070),   # trapezius / upper chest
    (0.770, 0.125, 0.100),   # chest max
    (0.640, 0.104, 0.082),   # mid-chest / lower ribs
    (0.545, 0.082, 0.062),   # waist
    (0.470, 0.100, 0.080),   # pelvis / hip
    (0.430, 0.092, 0.070),   # crotch
]

# Chest ellipsoid (axilla reinforcement)
AXILLA_X_FRAC = 0.088
AXILLA_Z_FRAC = 0.050
AXILLA_R_X = 0.050
AXILLA_R_Y = 0.066
AXILLA_R_Z = 0.040

# Head (skull + jaw)
SKULL_CENTER_Y = 0.934
SKULL_R_X = 0.054
SKULL_R_Y = 0.068
SKULL_R_Z = 0.060
JAW_CENTER_Y = 0.884
JAW_CENTER_Z = 0.038
JAW_R_X = 0.037
JAW_R_Y = 0.022
JAW_R_Z = 0.040
NECK_TOP_Y = 0.868
NECK_BOT_Y = 0.790

# Foot (rounded box): bottom at y=0, center z = FOOT_CENTER_Z (heel back)
FOOT_CENTER_X_FRAC = 0.055  # lateral, adjusted by ANKLE_X_FRAC scale? keep horizontal
FOOT_CENTER_Z_FRAC = 0.028  # in units of H, from grid origin
FOOT_TIP_FRAC = 0.118


@dataclass(frozen=True)
class Preset:
    """A body configuration.  All radii/widths are fractions of total height."""
    name: str
    height_m: float
    chest: float = 1.0     # torso width multiplier
    pelvis: float = 1.0    # pelvis width multiplier
    waist: float = 1.0     # waist width multiplier
    shoulder: float = 1.0  # shoulder width multiplier
    muscle: float = 1.0    # limb radius multiplier
    neck: float = 1.0      # neck radius multiplier
    depth: float = 1.0     # depth (z) multiplier
    arms: str = "down"     # pose: 'down' (standing) or 'out' (T-pose)

    def scale(self, height_m=None):
        if height_m is not None:
            return replace(self, height_m=height_m)
        return self


PRESETS: Dict[str, Preset] = {
    "slim_male":     Preset("slim_male", 1.75, chest=0.80, pelvis=0.85, waist=0.82, shoulder=0.87, muscle=0.84, neck=0.90, depth=0.90),
    "average_male":  Preset("average_male", 1.75, chest=1.00, pelvis=1.00, waist=1.00, shoulder=1.00, muscle=1.00, neck=1.00, depth=1.00),
    "athletic_male": Preset("athletic_male", 1.75, chest=1.22, pelvis=1.05, waist=0.84, shoulder=1.18, muscle=1.27, neck=1.10, depth=1.12),
    "female_average":Preset("female_average", 1.65, chest=0.80, pelvis=1.24, waist=0.72, shoulder=0.80, muscle=0.82, neck=0.82, depth=0.90),
}


def get_preset(name: str) -> Preset:
    if name not in PRESETS:
        raise KeyError(f"unknown preset '{name}'. Available: {sorted(PRESETS)}")
    return PRESETS[name]


@dataclass(frozen=True)
class Segment:
    """One skeleton segment with anatomical radii and layout."""
    name: str
    side: str                 # 'center', 'left', 'right'
    p0: Tuple[float, float, float]   # (x,y,z) fractions of H
    p1: Tuple[float, float, float]
    r0: float
    r1: float
    kind: str = "tapered_capsule"     # 'tapered_capsule', 'ellipsoid', 'box'
    extra: Dict = field(default_factory=dict)


def torso_profile(p: Preset) -> List[Tuple[float, float, float]]:
    """Torso ellipsoid profile adapted to the preset (fractions of H)."""
    out = []
    for (y, rx, rz) in TORSO_PROFILE:
        if y >= 0.795:            # trapezius / upper chest
            m = p.shoulder * p.chest * 0.5 + p.chest * 0.5
        elif y >= 0.600:          # chest / ribs
            m = p.chest
        elif y >= 0.515:          # waist
            m = p.waist
        else:                     # hip / pelvis / crotch
            m = p.pelvis
        rx = rx * m
        rz = rz * (0.5 + 0.5 * p.depth) * (0.5 + 0.5 * p.chest)
        out.append((y, rx, rz))
    return out


def landmarks(p: Preset, height: float) -> Dict[str, Tuple[float, float, float]]:
    """Analytic landmark positions in meters.

    Lateral sign convention: +X = LEFT, +Z = FRONT, Y up, y=0 at soles.
    """
    H = height
    ch, pl, wa, sh, mus = p.chest, p.pelvis, p.waist, p.shoulder, p.muscle

    shoulder_y = Y_SHOULDER * H
    shoulder_x = SHOULDER_X_FRAC * H * sh
    if p.arms == "out":
        elbow_x = shoulder_x + 0.180 * H
        wrist_x = shoulder_x + 0.370 * H
        hand_x = shoulder_x + 0.500 * H
    else:
        elbow_x = ELBOW_X_FRAC * H * max(sh, 1.0)
        wrist_x = WRIST_X_FRAC * H * max(sh, 1.0)
        hand_x = HAND_X_FRAC * H * max(sh, 1.0)
    hip_x = HIP_X_FRAC * H * pl
    knee_x = KNEE_X_FRAC * H * pl
    ankle_x = ANKLE_X_FRAC * H * pl

    L = {}
    L["crown"] = (0.0, Y_CROWN * H, 0.0)
    L["head_center"] = (0.0, SKULL_CENTER_Y * H, 0.0)
    L["chin"] = (0.0, Y_CHIN * H, 0.078 * H)
    L["neck_front"] = (0.0, Y_NECK * 0.5 * H + Y_CHIN * 0.5 * H, 0.030 * H)
    L["neck_base"] = (0.0, Y_NECK * H, 0.038 * H)
    L["shoulder_line"] = (0.0, shoulder_y, 0.015 * H)
    L["chest_front"] = (0.0, Y_CHEST * H, 0.093 * ch * H)
    L["chest_left"] = (-CHEST_R_X * ch * H, Y_CHEST * H, 0.0)
    L["waist_front"] = (0.0, Y_NAVEL * H, WAIST_R_Z * wa * H)
    L["belly_front"] = (0.0, Y_NAVEL * H + 0.020 * H, WAIST_R_Z * wa * 0.75 * H)
    L["navel"] = (0.0, Y_NAVEL * H, WAIST_R_Z * wa * H * 0.85)
    L["hip_center"] = (0.0, Y_HIP * H, 0.0)
    L["crotch"] = (0.0, Y_CROTCH * H, 0.055 * H)
    L["knee_left"] = (-knee_x, Y_KNEE * H, 0.005 * H + KNEE_R * mus * H)
    L["knee_right"] = (knee_x, Y_KNEE * H, 0.005 * H + KNEE_R * mus * H)
    L["ankle_left"] = (-ankle_x, Y_ANKLE * H, 0.0)
    L["ankle_right"] = (ankle_x, Y_ANKLE * H, 0.0)
    L["foot_toe_left"] = (-ankle_x, 0.020 * H, 0.086 * H)
    L["foot_toe_right"] = (ankle_x, 0.020 * H, 0.086 * H)
    L["thigh_mid_left"] = (-hip_x - 0.010 * H, (Y_HIP + Y_KNEE) * 0.5 * H, 0.015 * H)
    elbow_y = ELBOW_Y_FRAC * H
    wrist_y = WRIST_Y_FRAC * H
    hand_tip_y = HAND_TIP_Y_FRAC * H
    if p.arms == "out":
        elbow_y = shoulder_y - 0.005 * H
        wrist_y = shoulder_y - 0.010 * H
        hand_tip_y = shoulder_y - 0.020 * H
    L["shoulder_left"] = (-(shoulder_x + DELT_R * (0.5 + 0.5 * sh) * H), shoulder_y, 0.015 * H)
    L["shoulder_right"] = (shoulder_x + DELT_R * (0.5 + 0.5 * sh) * H, shoulder_y, 0.015 * H)
    L["elbow_left"] = (-(elbow_x + ELBOW_R * mus * H), elbow_y, 0.010 * H)
    L["elbow_right"] = (elbow_x + ELBOW_R * mus * H, elbow_y, 0.010 * H)
    L["wrist_left"] = (-(wrist_x + HAND_TOP * mus * H), wrist_y, 0.010 * H)
    L["wrist_right"] = (wrist_x + HAND_TOP * mus * H, wrist_y, 0.010 * H)
    L["hip_left"] = (-hip_x, Y_HIP * H, 0.0)
    L["hip_right"] = (hip_x, Y_HIP * H, 0.0)
    L["hip_waist_mid"] = (0.0, Y_HIP * H, 0.0)
    return L


def segments(p: Preset, height: float) -> List[Segment]:
    """Return all skeleton segments (anthropometric, FACT of the model)."""
    H = height
    ch, pl, wa, sh, mus, neck = p.chest, p.pelvis, p.waist, p.shoulder, p.muscle, p.neck
    depth = p.depth

    out: List[Segment] = []

    def add(name, side, p0, p1, r0, r1, kind="tapered_capsule", extra=None):
        out.append(Segment(name, side, p0, p1, r0, r1, kind, extra or {}))

    # Neck
    add("neck", "center",
        (0.0, NECK_BOT_Y * H, 0.0),
        (0.0, NECK_TOP_Y * H, 0.0),
        NECK_R * neck * H, NECK_R * neck * H * 0.92,
        "tapered_capsule")

    # Torso profile ellipsoids (center spine)
    prof = torso_profile(p)
    for i, (y, rx, rz) in enumerate(prof):
        TOWEL_RY = {0: 0.050, 1: 0.048, 2: 0.085, 3: 0.075, 4: 0.058, 5: 0.070, 6: 0.050}
        add(f"torso_{i}", "center",
            (0.0, y * H, 0.0), (0.0, y * H, 0.0),
            rx * H, rz * H, "ellipsoid", {"ry": TOWEL_RY.get(i, 0.075) * H})

    # Axilla reinforcement (left and right)
    for s in (-1, 1):
        add(f"axilla_{'L' if s < 0 else 'R'}", "center" if s == 0 else ("left" if s < 0 else "right"),
            (s * AXILLA_X_FRAC * H * ch, Y_CHEST * H, AXILLA_Z_FRAC * H),
            (s * AXILLA_X_FRAC * H * ch, Y_CHEST * H, AXILLA_Z_FRAC * H),
            AXILLA_R_X * H * ch, AXILLA_R_X * H * ch, "ellipsoid",
            {"ry": AXILLA_R_Y * H, "rz": AXILLA_R_Z * H * depth})

    # Shoulders / trapezius
    add("trapezius", "center",
        (0.0, 0.815 * H, -0.020 * H), (0.0, 0.815 * H, -0.020 * H),
        SHOULDER_HALF_W * sh * 0.72 * H, SHOULDER_HALF_W * sh * 0.72 * H, "ellipsoid",
        {"ry": 0.036 * H, "rz": 0.055 * H})

    # Head
    add("skull", "center",
        (0.0, SKULL_CENTER_Y * H, 0.0), (0.0, SKULL_CENTER_Y * H, 0.0),
        SKULL_R_X * H, SKULL_R_X * H, "ellipsoid",
        {"ry": SKULL_R_Y * H, "rz": SKULL_R_Z * H})
    add("jaw", "center",
        (0.0, JAW_CENTER_Y * H, JAW_CENTER_Z * H), (0.0, JAW_CENTER_Y * H, JAW_CENTER_Z * H),
        JAW_R_X * H, JAW_R_X * H, "ellipsoid",
        {"ry": JAW_R_Y * H, "rz": JAW_R_Z * H})

    # Arms (left = +x in world: lateral positive; use left = +x)
    t_pose = (p.arms == "out")
    shoulder_y = Y_SHOULDER * H
    upper_start_y = (shoulder_y + 0.012 * H) if not t_pose else shoulder_y
    elbow_y = shoulder_y - 0.005 * H if t_pose else ELBOW_Y_FRAC * H
    wrist_y = shoulder_y - 0.010 * H if t_pose else WRIST_Y_FRAC * H
    hand_tip_y = shoulder_y - 0.020 * H if t_pose else HAND_TIP_Y_FRAC * H
    for s, side in ((1, "left"), (-1, "right")):
        shx = SHOULDER_X_FRAC * H * sh
        if t_pose:
            # horizontal arms: elbow/wrist/hand extend well past the deltoid
            elbow_x = shx + 0.180 * H
            wrist_x = shx + 0.370 * H
            hand_x = shx + 0.500 * H
        else:
            elbow_x = ELBOW_X_FRAC * H * max(sh, 1.0)
            wrist_x = WRIST_X_FRAC * H * max(sh, 1.0)
            hand_x = HAND_X_FRAC * H * max(sh, 1.0)
        # Deltoid
        add(f"deltoid_{side}", side,
            (s * shx, shoulder_y, 0.012 * H), (s * shx, shoulder_y, 0.012 * H),
            DELT_R * (0.5 + 0.5 * sh) * H * (0.5 + 0.5 * mus),
            DELT_R * (0.5 + 0.5 * sh) * H * (0.5 + 0.5 * mus), "ellipsoid",
            {"ry": DELT_R * 1.05 * H, "rz": DELT_R * 1.05 * H})
        # Upper arm
        add(f"arm_upper_{side}", side,
            (s * shx, upper_start_y, ARM_CHEST_DEPTH * H),
            (s * elbow_x, elbow_y, 0.010 * H),
            ARM_UPPER_TOP * mus * H, ARM_UPPER_BOT * mus * H)
        # Forearm
        add(f"forearm_{side}", side,
            (s * elbow_x, elbow_y, 0.010 * H),
            (s * wrist_x, wrist_y, 0.010 * H),
            ARM_FOREARM_TOP * mus * H, ARM_FOREARM_BOT * mus * H)
        # Elbow joint
        add(f"elbow_{side}", side,
            (s * elbow_x, elbow_y, 0.010 * H), (s * elbow_x, elbow_y, 0.010 * H),
            ELBOW_R * mus * H, ELBOW_R * mus * H, "ellipsoid",
            {"ry": ELBOW_R * mus * 0.85 * H, "rz": ELBOW_R * mus * 0.85 * H})
        # Hand (wrist capsule -> fingertip)
        add(f"hand_{side}", side,
            (s * wrist_x, wrist_y, 0.010 * H),
            (s * hand_x, hand_tip_y, 0.014 * H),
            HAND_TOP * mus * H, HAND_BOT * mus * H)

    # Legs
    for s, side in ((1, "left"), (-1, "right")):
        hip_x = HIP_X_FRAC * H * pl
        knee_x = KNEE_X_FRAC * H * pl
        ankle_x = ANKLE_X_FRAC * H * pl
        # Thigh
        add(f"thigh_{side}", side,
            (s * hip_x, Y_HIP * H, 0.000 * H),
            (s * knee_x, Y_KNEE * H, 0.000 * H),
            THIGH_TOP * mus * H, THIGH_BOT * mus * H)
        # Calf (with subtle calf bulge via radius profile bump)
        add(f"calf_{side}", side,
            (s * knee_x, Y_KNEE * H, 0.000 * H),
            (s * ankle_x, Y_ANKLE * H, 0.000 * H),
            CALF_MID * mus * H, CALF_BOT * mus * H, "tapered_capsule",
            {"bulge": CALF_TOP * mus * H, "bulge_t": 0.28, "bulge_width": 0.22})
        # Knee joint (subtle)
        add(f"knee_{side}", side,
            (s * knee_x, Y_KNEE * H, 0.005 * H), (s * knee_x, Y_KNEE * H, 0.005 * H),
            KNEE_R * mus * H, KNEE_R * mus * H, "ellipsoid",
            {"ry": KNEE_R * mus * 0.9 * H, "rz": KNEE_R * mus})
        # Ankle joint
        add(f"ankle_{side}", side,
            (s * ankle_x, Y_ANKLE * H, 0.000 * H), (s * ankle_x, Y_ANKLE * H, 0.000 * H),
            ANKLE_R * H, ANKLE_R * H, "ellipsoid",
            {"ry": ANKLE_R * 0.85 * H, "rz": ANKLE_R * 0.9 * H})
        # Foot (rounded box, heel-to-toe)
        add(f"foot_{side}", side,
            (s * ankle_x, 0.019 * H, 0.014 * H),
            (s * ankle_x, 0.019 * H, 0.014 * H),
            0.042 * H, 0.042 * H, "box",
            {"half_y": 0.019 * H, "half_z": 0.072 * H, "radius": 0.018 * H})

    return out


def body_bbox(p: Preset, height: float, pad: float = 0.14) -> Tuple[float, float, float, float, float, float]:
    """Approximate world-space bounding box (xmin, xmax, ymin, ymax, zmin, zmax)."""
    H = height
    # estimate lateral extreme of the body (shoulders/arms)
    shx = SHOULDER_X_FRAC * H * max(p.shoulder, 1.0)
    hand_x = HAND_X_FRAC * H * max(p.shoulder, 1.0)
    if p.arms == "out":
        hand_x = shx + 0.500 * H
    lateral = max(shx, hand_x) + HAND_TOP * p.muscle * H + 0.02 * H
    lateral = max(lateral, PELVIS_R_X * p.pelvis * H * 1.15)
    z_front = 0.125 * H
    z_back = -0.065 * H
    y_min, y_max = 0.0, 1.005 * H
    return (-lateral - pad, lateral + pad, y_min - pad, y_max + pad, z_back - pad, z_front + pad)
