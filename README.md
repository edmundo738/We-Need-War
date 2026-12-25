# We-Need-War

Motor procedural CPU-first que constrói, valida, consulta e exporta humanos
anatomicamente coerentes (manequins antropométricos) a partir de pré-sets
de biotipo.

## Presets validados (down-pose e T-pose/arms=out)

- `slim_male` — PASS
- `average_male` — PASS
- `athletic_male` — PASS
- `female_average` — PASS

## Pose

Dois modos de braços: `down` (posição estática em pé) e `out` (T-pose).
Controlado com `--arms down|out` na CLI; pré-set-level via `Preset.arms`.

## Quickstart

```bash
python3 -m venv .venv
.venv/bin/pip install numpy trimesh scikit-image rtree pytest Pillow
.venv/bin/python -m anatomia_engine presets
.venv/bin/python -m anatomia_engine build --preset average_male --out build/average_male
.venv/bin/python -m anatomia_engine validate --model build/average_male/model.glb
.venv/bin/python -m anatomia_engine build --preset female_average --arms out --out build/female_average_tpose
```

Documentação: `docs/ARCHITECTURE.md`, `docs/AUDIT.md`, `docs/KNOWN_LIMITATIONS.md`, `report.md`.
Testes: `.venv/bin/python -m pytest tests/ -q`
