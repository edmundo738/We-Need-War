"""Load a previously-built model from disk."""
import trimesh
from .pipeline import HumanModel


def load_mesh(path):
    m = trimesh.load(path, force="mesh")
    return m
