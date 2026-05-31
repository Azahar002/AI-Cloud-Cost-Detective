import asyncio
import json
import os
import uuid
from contextlib import asynccontextmanager

import bcrypt
import jwt
from dotenv import load_dotenv
from fastapi import BackgroundTasks, Depends, FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel

load_dotenv()

import ai_analyzer
import azure_scanner as az
import db

JWT_SECRET = os.getenv("JWT_SECRET", "dev-secret-change-in-production")
JWT_ALGORITHM = "HS256"

_security = HTTPBearer(auto_error=False)
_progress_queues: dict[str, asyncio.Queue] = {}


@asynccontextmanager
async def lifespan(app: FastAPI):
    await db.init_db()
    yield
    await db.close_db()


app = FastAPI(title="AI Cloud Cost Detective", lifespan=lifespan)

from fastapi.middleware.cors import CORSMiddleware

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)


# ---------- Auth helpers ----------

class SignupRequest(BaseModel):
    email: str
    password: str


class LoginRequest(BaseModel):
    email: str
    password: str


class AnalyzeRequest(BaseModel):
    resource_group: str


def _create_token(user_id: int, email: str) -> str:
    return jwt.encode({"sub": str(user_id), "email": email}, JWT_SECRET, algorithm=JWT_ALGORITHM)


async def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(_security),
) -> dict:
    if not credentials:
        raise HTTPException(status_code=401, detail="Not authenticated")
    try:
        payload = jwt.decode(credentials.credentials, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        return {"id": int(payload["sub"]), "email": payload["email"]}
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")


# ---------- Auth endpoints ----------

@app.post("/api/auth/signup")
async def signup(body: SignupRequest):
    if await db.get_user_by_email(body.email):
        raise HTTPException(status_code=400, detail="Email already registered")
    hashed = bcrypt.hashpw(body.password.encode(), bcrypt.gensalt()).decode()
    user = await db.create_user(body.email, hashed)
    return {"token": _create_token(user["id"], user["email"]), "email": user["email"]}


@app.post("/api/auth/login")
async def login(body: LoginRequest):
    user = await db.get_user_by_email(body.email)
    if not user or not bcrypt.checkpw(body.password.encode(), user["password_hash"].encode()):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    return {"token": _create_token(user["id"], user["email"]), "email": user["email"]}


# ---------- Protected endpoints ----------

@app.get("/api/resource-groups")
async def list_resource_groups(_user: dict = Depends(get_current_user)):
    try:
        groups = await asyncio.to_thread(az.get_resource_groups)
        return {"resource_groups": [g["name"] for g in groups]}
    except az.AzureCliNotFoundError as e:
        raise HTTPException(status_code=503, detail=str(e))
    except az.AzureNotLoggedInError as e:
        raise HTTPException(status_code=401, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/analyze")
async def analyze(
    body: AnalyzeRequest,
    background_tasks: BackgroundTasks,
    user: dict = Depends(get_current_user),
):
    analysis_id = str(uuid.uuid4())
    _progress_queues[analysis_id] = asyncio.Queue()
    background_tasks.add_task(_run_analysis, analysis_id, body.resource_group, user["id"])
    return {"analysis_id": analysis_id}


async def _run_analysis(analysis_id: str, resource_group: str, user_id: int | None = None) -> None:
    queue = _progress_queues.get(analysis_id)

    async def push(msg: str) -> None:
        if queue:
            await queue.put(msg)

    try:
        await push("Fetching resource groups...")
        resources: list[dict] = await asyncio.to_thread(az.get_resources, resource_group)

        await push(f"Scanning resources in {resource_group}...")

        await push("Analyzing costs with AI...")
        analysis: dict = await asyncio.to_thread(ai_analyzer.analyze, resources)

        await push("Storing results...")
        issues_found = len(analysis.get("issues", []))
        total_savings = analysis.get("total_estimated_savings_usd", 0)
        estimated_savings = f"${total_savings:.2f}" if total_savings else "$0.00"

        await db.save_analysis(
            analysis_id=analysis_id,
            resource_group=resource_group,
            resources_scanned=len(resources),
            issues_found=issues_found,
            estimated_savings=estimated_savings,
            analysis_result=analysis,
            user_id=user_id,
        )

        result_payload = json.dumps({
            "resource_group": resource_group,
            "resources": resources,
            "count": len(resources),
            "analysis": analysis,
        })
        await push(f"Analysis complete:{result_payload}")

    except Exception as e:
        error_msg = str(e)
        try:
            await db.save_analysis_error(analysis_id, error_msg)
        except Exception:
            pass
        await push(f"Analysis error:{error_msg}")

    finally:
        await asyncio.sleep(5)
        _progress_queues.pop(analysis_id, None)


@app.websocket("/ws/progress/{analysis_id}")
async def ws_progress(websocket: WebSocket, analysis_id: str):
    await websocket.accept()
    queue = _progress_queues.get(analysis_id)

    if queue is None:
        await websocket.send_text("Analysis error:Unknown analysis ID")
        await websocket.close()
        return

    try:
        while True:
            try:
                message = await asyncio.wait_for(queue.get(), timeout=60.0)
            except asyncio.TimeoutError:
                await websocket.send_text("ping")
                continue

            await websocket.send_text(message)

            if message.startswith("Analysis complete:") or message.startswith("Analysis error:"):
                break

    except WebSocketDisconnect:
        pass

    finally:
        _progress_queues.pop(analysis_id, None)


@app.get("/api/history")
async def history(user: dict = Depends(get_current_user)):
    try:
        rows = await db.get_history(user_id=user["id"])
        for row in rows:
            if row.get("created_at"):
                row["created_at"] = row["created_at"].isoformat()
        return {"analyses": rows}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/history/{analysis_id}")
async def history_detail(analysis_id: str, user: dict = Depends(get_current_user)):
    row = await db.get_analysis_by_id(analysis_id)
    if not row:
        raise HTTPException(status_code=404, detail="Analysis not found")
    if row.get("user_id") != user["id"]:
        raise HTTPException(status_code=403, detail="Forbidden")
    if row.get("created_at"):
        row["created_at"] = row["created_at"].isoformat()
    return row
