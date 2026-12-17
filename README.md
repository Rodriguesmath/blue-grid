# Blue Grid

Mapa de rotas acessíveis para cadeirantes no **Centro de Campina Grande (PB)**, com altimetria SRTM 30m, dados de calçadas do OpenStreetMap, alertas por voz neural e relato colaborativo de obstáculos.

## Como rodar o protótipo

### 1. Backend (FastAPI)
```bash
cd /home/Rodrigues/projetos/blue-grid/backend
.venv/bin/uvicorn app.main:app --reload --port 8000
```

### 2. Frontend (React + Vite + Leaflet)
Em outro terminal:
```bash
cd /home/Rodrigues/projetos/blue-grid/frontend
npm run dev
```
Acesse: `http://localhost:5173`

## Testes
```bash
cd /home/Rodrigues/projetos/blue-grid/backend && PYTHONPATH=. .venv/bin/pytest -v
cd /home/Rodrigues/projetos/blue-grid/frontend && npm run build
```

## Métricas de acessibilidade por rota

Cada uma das três rotas (`menor inclinação`, `mais segura`, `mais rápida`) traz uma ficha calculada no backend (`backend/app/metrics.py`) a partir dos atributos reais das arestas. Nada é hardcoded por objetivo: se duas rotas usam o mesmo caminho, os números coincidem.

Para a demo, o app abre em **Açude Velho → Rua Maciel Pinheiro** (subida). Nesse par a mais rápida fica mais tempo na pista e gasta menos; a mais segura desvia para calçada melhor e custa mais; a de menor inclinação é a mais longa.

### 1. % do trajeto na pista

Parcela da distância em que o cadeirante precisa ir na rua, e não na calçada. Em cada trecho a fração é o **máximo** entre as causas abaixo (não soma — o pior motivo já tira a pessoa da calçada):

| Causa (atributo da aresta) | Fração na pista |
| --- | --- |
| `width_m` &lt; 1,20 m | 100% — faixa livre abaixo do mínimo da NBR 9050 |
| 1,20 m ≤ `width_m` &lt; 1,50 m | linear de 100% até 0% — no mínimo legal, poste ou pedestre empurra a cadeira para a pista. O grafo sintético começa em 1,20 m, então é esta faixa que diferencia calçada estreita |
| `width_m` ≥ 1,50 m | 0% por largura (1,50 m é a faixa recomendada) |
| `has_ramp = false` | 70% — sem rebaixamento, o meio-fio obriga a descer para a pista |
| `surface_quality` ≤ 2 | 80% — piso inutilizável, desvio pela pista |
| `surface_quality` = 3 | 20% |
| `surface_quality` ≥ 4 | 0% por piso |
| obstáculo de severidade alta ou bloqueio (`obstacle_penalty` ≥ 8) | 70% |
| obstáculo médio (`obstacle_penalty` ≥ 2,5) | 35% |
| aresta totalmente bloqueada | 100% |

O percentual da rota é a média dessas frações ponderada pela distância.

### 2. Índice de esforço (1 a 5) e calorias

O índice resume distância, subida, inclinação média, qualidade do piso e quantidade de trechos sem rampa. Cada fator vira um número de 0 a 1 e entra com peso fixo:

- distância / 1.600 m → peso 0,32
- subida acumulada (só Δh positivo) / 35 m → peso 0,30
- inclinação média / 8,33% (limite de rampa da NBR 9050) → peso 0,16
- (5 − qualidade média do piso) / 3 → peso 0,12
- trechos com `has_ramp = false` / 12 → peso 0,10

O escore vira rótulo: &lt; 0,20 muito baixo · &lt; 0,34 baixo · &lt; 0,48 moderado · &lt; 0,62 alto · acima disso muito alto.

As calorias são uma **estimativa** do gasto da propulsão manual, não calorimetria e sem metabolismo basal. Massa padrão: **70 kg** de usuário + **15 kg** de cadeira (`DEFAULT_USER_MASS_KG` em `metrics.py`).

Trabalho mecânico em cada trecho:

`F = m · g · max(c + Δh/d, 0,35 · c)`

`c` é o coeficiente de rolamento pelo piso: 0,012 (qualidade 5) até 0,035 (qualidade 1). Piso duro fica na ordem de 0,01 e carpete alto chegou a 0,029 (van der Woude, Geurts, Winkelman e Veeger, *J Med Eng Technol*, 2003). Em descida a gravidade ajuda, mas a resistência não fica negativa.

Trecho sem rampa soma ainda `m · g · 0,15 m · 6` — meio-fio de 15 cm com um fator de manobra, porque transpor o degrau custa mais do que um levantamento ideal.

`kcal ≈ trabalho (J) / 0,10 / 4184`

A eficiência 10% é a eficiência mecânica bruta da propulsão em aro, na faixa de 8,5% a 10,4% medida por van der Woude et al. (*Eur J Appl Physiol*, 1989). Nas rotas do centro o resultado cai dentro da faixa de Conger e Bassett (*Adapt Phys Activ Q*, 2011): cerca de 0,8 a 12,5 kcal·kg⁻¹·h⁻¹. O cartão mostra o valor com til e a palavra "estimativa".

### 3. Tempo e obstáculos

O tempo (`eta_minutes`) já existia: distância dividida por uma velocidade efetiva de cerca de 1,35 m/s, reduzida pela inclinação média (mínimo 0,7 m/s), arredondada para minutos. Os obstáculos são os reportes ativos a até 40 m de algum vértice da rota (`obstacles_count`). Os dois aparecem no cartão junto com as métricas novas.
