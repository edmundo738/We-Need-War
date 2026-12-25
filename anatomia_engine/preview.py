"""Multi-angle visual preview — pure CPU, no GPU.

Projects the mesh from 5 viewpoints (front / right / back / left / 3-4) and
renders shaded PNGs with Pillow.  This is a preview for the agent and humans
alike: it answers whether the silhouette is coherent, never whether it looks
beautiful (that is an artistic judgement we do not make).
"""
import numpy as np

try:
    from PIL import Image
    PIL_OK = True
except Exception:
    PIL_OK = False


def camera_basis(azimuth_deg, elevation_deg, target, dist=3.4, mesh_bounds=None, width=760, height=1000, fov_deg=36.0):
    """Build camera basis. If mesh_bounds given, increase dist so the mesh fits
    the frame width (T-pose needs a wider camera)."""
    if mesh_bounds is not None and width > 0:
        half_span = max(mesh_bounds[1][0] - mesh_bounds[0][0],
                        mesh_bounds[1][2] - mesh_bounds[0][2], 1e-6) / 2.0
        focal_guess = (height / 2.0) / np.tan(np.radians(fov_deg) / 2.0)
        needed = half_span * focal_guess / (width / 2.0 * 0.85)
        dist = max(dist, needed)
    # recompute from basis (unchanged original math)
    az = np.radians(azimuth_deg)
    el = np.radians(elevation_deg)
    pos = np.array([
        target[0] + dist * np.sin(az) * np.cos(el),
        target[1] + dist * np.sin(el),
        target[2] + dist * np.cos(az) * np.cos(el),
    ])
    forward = np.array(target) - pos
    forward = forward / np.linalg.norm(forward)
    up = np.array([0.0, 1.0, 0.0])
    right = np.cross(up, forward)
    right = right / np.linalg.norm(right)
    true_up = np.cross(forward, right)
    return pos, forward, right, true_up


def render_png(mesh, azimuth=0.0, elevation=0.0, path=None,
               width=760, height=1000, light_dir=(0.45, 0.8, 0.5),
               target=None, fov_deg=36.0, max_faces=None):
    if not PIL_OK:
        return None
    from PIL import Image
    verts = np.asarray(mesh.vertices, dtype=np.float64)
    faces = np.asarray(mesh.faces, dtype=np.int64)
    if target is None:
        bb = mesh.bounds
        target = bb.mean(axis=0)

    pos, forward, right, true_up = camera_basis(azimuth, elevation, target,
                                                 mesh_bounds=mesh.bounds,
                                                 width=width, height=height,
                                                 fov_deg=fov_deg)
    R = np.column_stack([right, true_up, forward])
    rel = verts - pos
    cam = rel @ R                                    # (N,3): (x,y,z) cam space
    cam_z = cam[:, 2]
    in_front = cam_z > 0.05
    z_safe = np.where(in_front, cam_z, 1.0)
    focal = (height / 2.0) / np.tan(np.radians(fov_deg) / 2.0)
    sx = width / 2.0 + cam[:, 0] / z_safe * focal
    sy = height / 2.0 - cam[:, 1] / z_safe * focal

    face_pts = verts[faces]
    centers = face_pts.mean(axis=1)
    n_face = np.cross(face_pts[:, 1] - face_pts[:, 0], face_pts[:, 2] - face_pts[:, 0])
    n_len = np.linalg.norm(n_face, axis=1)
    safe = np.where(n_len > 1e-12, n_len, 1.0)
    n_face = n_face / safe[:, None]
    facing = np.sum(n_face * (pos - centers), axis=1) > 0
    light = np.array(light_dir, dtype=float)
    light /= np.linalg.norm(light)
    face_light = np.clip(np.sum(n_face * light, axis=1), 0.0, 1.0)

    face_depth = cam_z[faces].mean(axis=1)
    order = np.argsort(face_depth)     # far first -> near last (painter)
    order = order[facing[order]]
    if max_faces is not None and len(order) > max_faces:
        sel = np.linspace(0, len(order) - 1, max_faces).astype(int)
        order = order[sel]

    img = np.zeros((height, width, 3), dtype=np.uint8)
    img[:, :, :] = (24, 24, 28)          # dark canvas
    for idx in order:
        i, j, k = faces[idx]
        p0 = np.array([sx[i], sy[i]])
        p1 = np.array([sx[j], sy[j]])
        p2 = np.array([sx[k], sy[k]])
        minx = int(max(0, np.floor(min(p0[0], p1[0], p2[0]))))
        maxx = int(min(width, np.ceil(max(p0[0], p1[0], p2[0]))))
        miny = int(max(0, np.floor(min(p0[1], p1[1], p2[1]))))
        maxy = int(min(height, np.ceil(max(p0[1], p1[1], p2[1]))))
        if maxx - minx < 1 or maxy - miny < 1 or maxx <= 0 or maxy <= 0 or miny >= height or minx >= width:
            continue
        # clamp to valid image bounds for the slice
        minx = min(minx, width - 1)
        maxx = min(maxx, width - 1)
        miny = min(miny, height - 1)
        maxy = min(maxy, height - 1)
        area = (p1[0] - p0[0]) * (p2[1] - p0[1]) - (p2[0] - p0[0]) * (p1[1] - p0[1])
        if abs(area) < 1e-9:
            continue
        yy2, xx2 = np.mgrid[miny:maxy + 1, minx:maxx + 1]
        b0 = (p1[1] - p2[1]) * (xx2 - p2[0]) + (p2[0] - p1[0]) * (yy2 - p2[1])
        b1 = (p2[1] - p0[1]) * (xx2 - p2[0]) + (p0[0] - p2[0]) * (yy2 - p2[1])
        b2 = area - b0 - b1
        clip = (b0 >= 0) & (b1 >= 0) & (b2 >= 0)
        if not clip.any():
            continue
        light_ = face_light[idx]
        lam = 0.20 + 0.80 * light_
        base = np.array([0.66, 0.63, 0.60])
        col = (base * lam * 255).astype(np.uint8)
        region = img[miny:maxy + 1, minx:maxx + 1]
        region[clip] = col

    # subtle gradient at bottom (ground) and dark vignette at edges
    ground_y = int(height * 0.9)
    img[ground_y:, :, :] = (30, 30, 34)

    pil_img = Image.fromarray(img, "RGB")
    if path:
        pil_img.save(path)
    return img


ANGLES = [
    ("front", 0.0, 0.0),
    ("right", 90.0, 0.0),
    ("back", 180.0, 0.0),
    ("left", 270.0, 0.0),
    ("three_quarter", 38.0, 10.0),
]


def render_all(mesh, outdir, width=760, height=1000, max_faces=None):
    import os
    os.makedirs(outdir, exist_ok=True)
    paths = []
    for name, az, el in ANGLES:
        p = os.path.join(outdir, f"preview_{name}.png")
        render_png(mesh, azimuth=az, elevation=el, path=p, width=width, height=height,
                   max_faces=max_faces)
        paths.append(p)
    return paths
