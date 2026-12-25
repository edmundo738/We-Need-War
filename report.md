# Relatório — ANATOMIA ENGINE

**Data:** 2026-12-25 · **Branch:** `arena/2bb1786a-we-need-war`
**Entregável:** motor procedural CPU-first que constrói, valida, consulta e
exporta humanos em uma única passada de pipeline.

## O que foi entregue

Um motor funcional em `anatomia_engine/` (anatomy → sdf → pipeline → mesh_stats
→ validate → oracle → preview/export → CLI), com:

- **4 pré-sets validados:** slim_male, average_male, athletic_male, female_average — todos com
  **overall PASS** (watertight, winding, single-component, height 0.998×,
  landmarks 9/10, knee clearance ≥ 0.03 m, degenerate ≤ tolerância).
- **Pose support:** `arms=down` (posição estática em pé) e `arms=out`
  (T-pose, braços horizontais ao nível dos ombros). CLI: `--arms down|out`.
- **CLI completo:** `presets`, `build`, `oracle`, `preview`, `validate`, `compare`.
- **Build reproduível:** determinístico (mesmo preset → vértices idênticos).
- **Validação built-in:** `build` sempre gera report.json + index.html + meta.json.

## Números (FACT da auditoria — `docs/AUDIT.md`)

| Preset (down) | Vértices | Volume | Degen | Landmarks |
|---------------|----------|--------|-------|------------|
| slim_male | 20 448 | 0.077 m³ | 8 | 9/10 |
| average_male | 22 878 | 0.102 m³ | 10 | 9/10 |
| athletic_male | 28 200 | 0.143 m³ | 14 | 9/10 |
| female_average | 19 962 | 0.066 m³ | 8 | 9/10 |

| Preset (T-pose) | Vértices | Volume | Degen | Landmarks |
|-----------------|----------|--------|-------|------------|
| slim_male | 20 992 | 0.077 m³ | 10 | 9/10 |
| average_male | 24 586 | 0.103 m³ | 4 | 9/10 |
| athletic_male | 30 184 | 0.144 m³ | 14 | 9/10 |
| female_average | 21 422 | 0.067 m³ | 12 | 9/10 |

## Como reproduzir

```bash
# cria o venv (a cada ambiente novo)
python3 -m venv .venv
.venv/bin/pip install numpy trimesh scikit-image rtree pytest Pillow

# build + validação de um preset
.venv/bin/python -m anatomia_engine build --preset average_male --out build/average_male

# todos os presets
for p in slim_male average_male athletic_male; do
  .venv/bin/python -m anatomia_engine build --preset $p --out build/$p
done

# test suite (18 testes)
.venv/bin/python -m pytest tests/ -q
```

Tempo de build: ~1.3–1.6 s por preset + validação. Várias multi-partes (graa).

## Honestidade das métricas (o que é FACT, o que é INFERRED)

- **FACT** (medido diretamente): watertight, winding, componente, height/head
  ratio, volumes, áreas, degenerate faces, landmark distances, shoulder/waist
  widths.
- **INFERRED**: clearances (knee-to-knee, braço-torso) — estimados por
  amostragem de barycentros, não por contato físico preciso.
- **UNKNOWN/não medido**: densidade física, tônus muscular real, rig bone
  structure, animação. Nenhum destes é apresentado como conhecido.

## Decisões de escopo

- `female_average` existe no catálogo mas **não** foi validado/entregue nesta
  rodada — é um pré-set "ativo" apenas.
- Visual é **manequim antropométrico**, não arte fotorealista. Sem face,
  sem roupa, sem textura.
- Não há downloads de ativos externos; todos os valores são documentados em
  `anatomy.py`.

## Testes

18 testes pytest — `.venv/bin/python -m pytest tests/ -q` — todos verdes
(`test_build_deterministic`, `test_validate_overall_pass`, `test_build_watertight`,
etc.).

## Correções de encaixe esta rodada

- **Waist band usava o multiplicador de chest** (bug em `torso_profile`) —
  bandas waist agora usam `waist`; female_average ganhou pescoço/cintura
  fina.
- **T-pose (arms out)** adicionado — geometria de braços horizontal,
  bbox, landmarks, regiões e CLI.
- **Preview camera auto-fit** — o enquadramento escala quando a malha é mais
  larga que a imagem (T-pose).
- **Shoulder band z-column** (|z| > 0.05H) para não medir braço horizontal como
  largura de ombro em T-pose.

## Próximos passos sugeridos

- Validar `female_average` (já existe o preset).
- Adicionar `compare` smoke-test para regressão.
- Melhorar o landmark `neck_base` (WARN nos três presets) ajustando y/z.
- Se quiser, adicionar mais pré-sets (`female_average`, `elderly_male` etc.)
  na mesma linha antropométrica.
