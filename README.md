# We-Need-War

Motor procedural CPU-first que constrói, valida, consulta e exporta humanos
anatomicamente coerentes (manequins antropométricos) a partir de pré-sets
de biotipo.

## Presets validados

- `slim_male` — PASS
- `average_male` — PASS
- `athletic_male` — PASS

## Quickstart

```bash
python3 -m venv .venv
.venv/bin/pip install numpy trimesh scikit-image rtree pytest Pillow
.venv/bin/python -m anatomia_engine presets
.venv/bin/python -m anatomia_engine build --preset average_male --out build/average_male
.venv/bin/python -m anatomia_engine validate --model build/average_male/model.glb
```

Documentação: `docs/ARCHITECTURE.md`, `docs/AUDIT.md`, `report.md`.
Testes: `.venv/bin/python -m pytest tests/ -q`
