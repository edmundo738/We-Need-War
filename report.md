# Relatório — ANATOMIA ENGINE

**Data:** 2026-12-25 · **Branch:** `arena/2bb1786a-we-need-war`
**Entregável:** motor procedural CPU-first que constrói, valida, consulta e
exporta humanos em uma única passada de pipeline.

## O que foi entregue

Um motor funcional em `anatomia_engine/` (anatomy → sdf → pipeline → mesh_stats
→ validate → oracle → preview/export → CLI), com:

- **4 pré-sets validados:** slim_male, average_male, athletic_male, female_average — todos com
  **overall PASS** (watertight, winding, single-component, height ratio ~1.002,
  head ratio ~0.132, degenerate ≤ tolerância).
- **Pose support:** `arms=down` (posição estática em pé) e `arms=out`
  (T-pose, braços horizontais ao nível dos ombros). CLI: `--arms down|out`.
- **CLI completo:** `presets`, `build`, `oracle`, `preview`, `validate`, `compare`.
- **Build reproduível:** determinístico (mesmo preset → vértices idênticos).
- **Validação built-in:** `build` sempre gera report.json + index.html + meta.json.
- **9 novos testes de regressão** (31/31 verdes) cobrindo os 4 bugs corrigidos
  (ver seção abaixo).

## Números (FACT da auditoria — `docs/AUDIT.md`)

| Preset (down) | Vértices | Volume | Degen | Landmarks |
|---------------|----------|--------|-------|------------|
| slim_male | 20 464 | 0.077 m³ | 8 | 9/10 (neck_base WARN) |
| average_male | 22 976 | 0.104 m³ | 12 | 9/10 (neck_base WARN) |
| athletic_male | 28 254 | 0.144 m³ | 10 | 9/10 (neck_base WARN) |
| female_average | 19 992 | 0.067 m³ | 2 | 9/10 (neck_base WARN) |

| Preset (T-pose) | Vértices | Volume | Degen | Landmarks |
|-----------------|----------|--------|-------|------------|
| female_average | 21 400 | 0.068 m³ | 10 | 9/10 (neck_base WARN) |

## Como reproduzir

```bash
# cria o venv (a cada ambiente novo)
python3 -m venv .venv
.venv/bin/pip install numpy trimesh scikit-image rtree pytest Pillow

# build + validação de um preset
.venv/bin/python -m anatomia_engine build --preset average_male --out build/average_male

# todos os presets
for p in slim_male average_male athletic_male female_average; do
  .venv/bin/python -m anatomia_engine build --preset $p --out build/$p
done

# test suite (31 testes)
.venv/bin/python -m pytest tests/ -q
```

Tempo de build: ~30–50 s por preset (SDF exato + validação). CPU-first.

## Bugs corrigidos nesta rodada (architecture-review brief)

1. **SDF esferoide exato** — `sdf_ellipsoid` agora resolve o ponto mais próximo
   via Newton sobre o λ 1-D Lagrange (f(λ) = Σ(r_i d_i)²/(r_i²+λ)² − 1 = 0),
   com bracketing pole-safe and clampeado. Antes usava a aproximação (e−1)*rmin
   que subestimava a distância na direção dos eixos não mínimos. Pontos profundos
   (q2 < 0.3) usam a aproximação (erro ~4 mm, sem impacto na superfície).
   Verificação: Newton vs busca bruta da superfície (~1e-6 m em pontos regulares;
   < 5–10 mm em casos degenerados na planar de simetria — documentado em
   KNOWN_LIMITATIONS.md).
2. **Marching cubes spacing** — `pipeline.py` agora passa os intervalos reais
   por eixo (`dy,dx,dz`) derivados do linspace para `marching_cubes`, em vez do
   `spacing` nominal — antes, os vértices eram sistematicamente deslocados por
   uma diferença index-dependent.
3. **Clearance** — `oracle.clearance()` agora projeta barycentros de faces de
   cada região sobre o sub-mesh da região oposta (trimesh.proximity.closest_point),
   retornando distância superfície-a-superfície, em vez de barycentro pairwise.
   `knee_clearance()` foi reescrito para medir a faixa de joelho
   (±0.04H de 0.272H, split por signo do centro dos faces).
4. **Raycast** — `oracle.raycast()` atribui face por raio (não por argmin global):
   cada raio retorna seu próprio hit mais próximo e seu face_id. 1 raio retorna
   dict flat; ≥2 raios retornam `{hit, hits[]}`.

Testes de regressão adicionados em `tests/test_anatomia_engine.py` — todos
verdes (31/31).

## Honestidade das métricas (o que é FACT, o que é INFERRED)

- **FACT** (medido diretamente): watertight, winding, componente, height/head
  ratio, volumes, áreas, degenerate faces, landmark distances, shoulder/waist
  widths.
- **INFERRED**: clearances (knee-to-knee, braço-torso) — estimados por amostragem
  de barycentros com projeção em sub-mesh, não por contato físico preciso.
- **UNKNOWN/não medido**: densidade física, tônus muscular real, rig bone
  structure, animação, anatomia facial/mãos. Nenhum destes é apresentado como conhecido.

## Decisões de escopo

- SDF-first é um **protótipo experimental funcional**, NÃO a fundação definitiva.
  A direção recomendada registrada (não migrada) é topology-first + paramétrico
  + local SDF (malha anatômica base → deformação paramétrica → SDF só para fusão
  local). NÃO foi migrada nesta rodada; não se assume
  `ProceduralHumanGenerator` nem se afirma que topology-first exists.
- female_average foi validado nesta rodada (down + T-pose).
- Visual é **manequim antropométrico**, não arte fotorealista. Sem face,
  sem roupa, sem textura.
- Não há downloads de ativos externos; todos os valores são documentados em
  `anatomy.py`.

## Testes

31 testes pytest — `.venv/bin/python -m pytest tests/ -q` — todos verdes.

## Próximos passos sugeridos

- Validar `female_average` em T-pose (já existe o build, e agora valida).
- Adicionar `compare` smoke-test para regressão.
- Melhorar o landmark `neck_base` (WARN nos 4 presets) ajustando y/z.
- Documentar a direção topology-first + paramétrico em um documento de arquitetura
  adicional (RFP original).
