# Blue Grid — MVP Hackathon

Ecossistema integrado de mobilidade acessível para cadeirantes, ambientado no **Centro de Campina Grande (PB)**.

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
