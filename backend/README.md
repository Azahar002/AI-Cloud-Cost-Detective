# Backend — AI Cloud Cost Detective

FastAPI backend that scans Azure resources, runs AI cost analysis via OpenAI, and streams live progress over WebSocket.

## Prerequisites

- Python 3.10+
- Azure CLI installed and logged in (`az login`)
- PostgreSQL running locally on port 5432
- OpenAI API key

## Setup

```bash
cd backend
pip install -r requirements.txt
cp .env.example .env   # fill in OPENAI_API_KEY, DATABASE_URL, JWT_SECRET
```

## Start & Stop

### Using the project script (recommended)

Run from the **project root**. This also manages the frontend and checks PostgreSQL automatically.

```bash
# Start both backend and frontend
./cost-detective.sh start

# Stop both
./cost-detective.sh stop

# Restart
./cost-detective.sh restart

# Check status
./cost-detective.sh status

# View backend logs (live)
./cost-detective.sh logs backend
```

### Manual (backend only)

```bash
cd backend
uvicorn main:app --reload --port 8000
```

Stop with `Ctrl+C`.

## Runs On
- App: http://localhost:5173         
- API: http://localhost:8000
- Docs: http://localhost:8000/docs
