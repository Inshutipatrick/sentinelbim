"""
SentinelBIM — Python FastAPI Entry Point
Alternative to the Node.js backend. Provides the same REST API
surface using FastAPI + asyncpg + Google Gemini AI.

Author: T. Inshuti Abed Patrick · Nankai University
Reference: "IoT-BIM Proximity Detection for Construction Safety" (2026)

Usage:
    pip install -r requirements.txt
    cp .env.example .env   # fill in DB, Redis, GEMINI_API_KEY
    uvicorn main:app --host 0.0.0.0 --port 4000 --reload
"""

import os
import json
import re
import asyncio
from datetime import datetime, timedelta
from contextlib import asynccontextmanager
from typing import Optional, List

from fastapi import FastAPI, HTTPException, Depends, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel, EmailStr
from pydantic_settings import BaseSettings
from loguru import logger
import asyncpg
import google.generativeai as genai
from jose import jwt, JWTError
from passlib.context import CryptContext


# ── Settings ──────────────────────────────────────────────────
class Settings(BaseSettings):
    db_host: str = "localhost"
    db_port: int = 5432
    db_name: str = "sentinelbim"
    db_user: str = "sentinel"
    db_password: str = "changeme"
    redis_host: str = "localhost"
    redis_port: int = 6379
    jwt_secret: str = "change_me_in_production"
    jwt_expires_hours: int = 8
    gemini_api_key: str = ""
    frontend_url: str = "http://localhost:3000"
    alert_crane_radius_m: float = 22.0
    alert_proximity_threshold_m: float = 2.0

    class Config:
        env_file = ".env"
        extra = "ignore"

settings = Settings()


# ── Gemini AI client ──────────────────────────────────────────
genai.configure(api_key=settings.gemini_api_key)
gemini_model = genai.GenerativeModel(
    model_name="gemini-1.5-flash",
    generation_config=genai.types.GenerationConfig(
        max_output_tokens=800,
        temperature=0.3,
    ),
)

SYSTEM_PROMPT = """You are the SentinelBIM AI assistant for an intelligent construction site safety platform.
You have access to live scene context including worker positions, PPE violations, crane status, and incident history.
Always respond in 2-3 sentences maximum. End EVERY response with exactly this JSON block on a new line:
{"action":"<one of: highlight_crane|highlight_no_ppe|highlight_risk|evacuate|clear|osha_export|none>","detail":"<brief label>"}
Be factual, safety-focused, and concise. Use real numbers from the scene context provided."""


# ── Database pool ──────────────────────────────────────────────
db_pool: asyncpg.Pool = None

async def get_db() -> asyncpg.Pool:
    return db_pool


# ── Auth ──────────────────────────────────────────────────────
pwd_ctx = CryptContext(schemes=["bcrypt"], deprecated="auto")
bearer = HTTPBearer()

def create_token(payload: dict) -> str:
    exp = datetime.utcnow() + timedelta(hours=settings.jwt_expires_hours)
    return jwt.encode({**payload, "exp": exp}, settings.jwt_secret, algorithm="HS256")

def verify_token(credentials: HTTPAuthorizationCredentials = Depends(bearer)):
    try:
        payload = jwt.decode(credentials.credentials, settings.jwt_secret, algorithms=["HS256"])
        return payload
    except JWTError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token")

def require_role(roles: List[str]):
    def checker(user = Depends(verify_token)):
        if user.get("role") not in roles:
            raise HTTPException(status_code=403, detail=f"Role '{user.get('role')}' not permitted")
        return user
    return checker


# ── App lifespan ───────────────────────────────────────────────
@asynccontextmanager
async def lifespan(app: FastAPI):
    global db_pool
    dsn = f"postgresql://{settings.db_user}:{settings.db_password}@{settings.db_host}:{settings.db_port}/{settings.db_name}"
    db_pool = await asyncpg.create_pool(dsn, min_size=2, max_size=20)
    logger.info("PostgreSQL pool created")
    yield
    await db_pool.close()
    logger.info("PostgreSQL pool closed")


# ── FastAPI app ────────────────────────────────────────────────
app = FastAPI(
    title="SentinelBIM API",
    description="IoT-BIM Construction Safety Platform — T. Inshuti Abed Patrick · Nankai University",
    version="8.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.frontend_url, "http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ── Pydantic schemas ───────────────────────────────────────────
class LoginRequest(BaseModel):
    email: EmailStr
    password: str
    role: Optional[str] = None

class NLPQueryRequest(BaseModel):
    query: str
    sceneContext: Optional[dict] = {}

class IncidentCreate(BaseModel):
    type: str
    severity: str
    site_id: str
    zone: Optional[str] = None
    description: str
    worker_id: Optional[str] = None
    recordable: bool = False
    x: Optional[float] = None
    z: Optional[float] = None

class OSHA300Request(BaseModel):
    siteId: str
    from_date: str
    to_date: str

class PPEUpdate(BaseModel):
    ppe: bool


# ── Routes ────────────────────────────────────────────────────

@app.get("/health")
async def health():
    return {"status": "ok", "ts": int(datetime.utcnow().timestamp() * 1000), "service": "sentinelbim-python"}


# Auth
@app.post("/api/auth/login")
async def login(req: LoginRequest, pool: asyncpg.Pool = Depends(get_db)):
    # Demo mode fallback
    demo = {
        "admin@sentinelbim.io":   {"id": "demo-admin",  "name": "Admin User",      "role": "admin",    "password": "demo1234"},
        "safety@sentinelbim.io":  {"id": "demo-safety", "name": "Sarah Chen",       "role": "safety",   "password": "demo1234"},
        "engineer@sentinelbim.io":{"id": "demo-eng",    "name": "Mike Torres",      "role": "engineer", "password": "demo1234"},
    }
    user = None
    try:
        row = await pool.fetchrow("SELECT * FROM users WHERE email=$1 AND active=true", req.email)
        if row:
            user = dict(row)
            if not pwd_ctx.verify(req.password, user["password_hash"]):
                raise HTTPException(status_code=401, detail="Invalid credentials")
    except Exception:
        pass

    if not user and req.email in demo and req.password == demo[req.email]["password"]:
        user = demo[req.email]

    if not user:
        raise HTTPException(status_code=401, detail="Invalid credentials")

    token = create_token({"id": user["id"], "role": user["role"], "name": user["name"]})
    return {"token": token, "user": {"id": user["id"], "name": user["name"], "role": user["role"]}}


# Workers
@app.get("/api/workers")
async def get_workers(site: Optional[str] = None, zone: Optional[str] = None,
                      ppe: Optional[bool] = None, limit: int = 200,
                      pool: asyncpg.Pool = Depends(get_db), user=Depends(verify_token)):
    where, vals = ["1=1"], []
    if site: where.append(f"site_id = ${len(vals)+1}"); vals.append(site)
    if zone: where.append(f"zone = ${len(vals)+1}"); vals.append(zone)
    if ppe is not None: where.append(f"has_ppe = ${len(vals)+1}"); vals.append(ppe)
    vals.append(limit)
    rows = await pool.fetch(
        f"SELECT id,name,zone,has_ppe,x,z,risk_score,last_seen,site_id FROM workers "
        f"WHERE {' AND '.join(where)} ORDER BY last_seen DESC LIMIT ${len(vals)}", *vals)
    return {"workers": [dict(r) for r in rows], "total": len(rows)}


@app.patch("/api/workers/{worker_id}/ppe")
async def update_ppe(worker_id: str, body: PPEUpdate,
                     pool: asyncpg.Pool = Depends(get_db),
                     user=Depends(require_role(["admin", "safety"]))):
    row = await pool.fetchrow(
        "UPDATE workers SET has_ppe=$1, updated_at=NOW() WHERE id=$2 RETURNING id,name,has_ppe",
        body.ppe, worker_id)
    if not row:
        raise HTTPException(status_code=404, detail="Worker not found")
    return dict(row)


# Alerts
@app.get("/api/alerts")
async def get_alerts(severity: Optional[str] = None, resolved: Optional[bool] = None,
                     site: Optional[str] = None, limit: int = 100,
                     pool: asyncpg.Pool = Depends(get_db), user=Depends(verify_token)):
    where, vals = ["1=1"], []
    if severity: where.append(f"severity = ${len(vals)+1}"); vals.append(severity)
    if site:     where.append(f"site_id = ${len(vals)+1}"); vals.append(site)
    if resolved is not None:
        where.append("resolved_at IS NOT NULL" if resolved else "resolved_at IS NULL")
    vals.append(limit)
    rows = await pool.fetch(
        f"SELECT * FROM alerts WHERE {' AND '.join(where)} ORDER BY created_at DESC LIMIT ${len(vals)}", *vals)
    return {"alerts": [dict(r) for r in rows], "total": len(rows)}


@app.post("/api/alerts/{alert_id}/acknowledge")
async def acknowledge_alert(alert_id: str, pool: asyncpg.Pool = Depends(get_db),
                             user=Depends(require_role(["admin", "safety"]))):
    row = await pool.fetchrow(
        "UPDATE alerts SET resolved_at=NOW(), resolved_by=$1 WHERE id=$2 RETURNING id,resolved_at",
        user["id"], alert_id)
    if not row:
        raise HTTPException(status_code=404, detail="Alert not found")
    return dict(row)


# Incidents
@app.get("/api/incidents")
async def get_incidents(site: Optional[str] = None, type: Optional[str] = None,
                        severity: Optional[str] = None, limit: int = 100,
                        pool: asyncpg.Pool = Depends(get_db), user=Depends(verify_token)):
    where, vals = ["1=1"], []
    if site:     where.append(f"i.site_id = ${len(vals)+1}"); vals.append(site)
    if type:     where.append(f"i.type = ${len(vals)+1}"); vals.append(type)
    if severity: where.append(f"i.severity = ${len(vals)+1}"); vals.append(severity)
    vals.append(limit)
    rows = await pool.fetch(
        f"SELECT i.*, w.name AS worker_name FROM incidents i "
        f"LEFT JOIN workers w ON i.worker_id=w.id "
        f"WHERE {' AND '.join(where)} ORDER BY i.occurred_at DESC LIMIT ${len(vals)}", *vals)
    return {"incidents": [dict(r) for r in rows], "total": len(rows)}


@app.post("/api/incidents", status_code=201)
async def create_incident(body: IncidentCreate, pool: asyncpg.Pool = Depends(get_db),
                          user=Depends(require_role(["admin", "safety"]))):
    row = await pool.fetchrow(
        "INSERT INTO incidents (type,severity,worker_id,site_id,zone,description,recordable,reported_by,occurred_at) "
        "VALUES ($1,$2,$3,$4,$5,$6,$7,$8,NOW()) RETURNING *",
        body.type, body.severity, body.worker_id, body.site_id,
        body.zone, body.description, body.recordable, user["id"])
    return dict(row)


# Sites
@app.get("/api/sites")
async def get_sites(pool: asyncpg.Pool = Depends(get_db), user=Depends(verify_token)):
    rows = await pool.fetch("SELECT id,name,address,timezone,active FROM sites ORDER BY name")
    return {"sites": [dict(r) for r in rows]}

@app.get("/api/sites/{site_id}/stats")
async def get_site_stats(site_id: str, pool: asyncpg.Pool = Depends(get_db), user=Depends(verify_token)):
    w = await pool.fetchrow("SELECT COUNT(*) AS total, COUNT(*) FILTER(WHERE has_ppe) AS ppe_ok FROM workers WHERE site_id=$1", site_id)
    a = await pool.fetchrow("SELECT COUNT(*) FILTER(WHERE severity='critical' AND resolved_at IS NULL) AS critical FROM alerts WHERE site_id=$1", site_id)
    i = await pool.fetchrow("SELECT COUNT(*) FILTER(WHERE recordable) AS recordable FROM incidents WHERE site_id=$1 AND occurred_at > NOW()-INTERVAL '30d'", site_id)
    rec = int(i["recordable"] or 0)
    return {
        "siteId": site_id, "workers": dict(w), "alerts": dict(a),
        "trir": round((rec / 200000) * 100 * 1000, 2) if rec else 0.00,
        "generatedAt": datetime.utcnow().isoformat()
    }


# Analytics
@app.get("/api/analytics/risk")
async def get_risk(site: str = "alpha", pool: asyncpg.Pool = Depends(get_db), user=Depends(verify_token)):
    row = await pool.fetchrow(
        "SELECT COUNT(*) FILTER(WHERE severity='critical' AND resolved_at IS NULL) AS critical_alerts, "
        "COUNT(*) FILTER(WHERE resolved_at IS NULL) AS open_alerts FROM alerts WHERE site_id=$1", site)
    wrow = await pool.fetchrow("SELECT COUNT(*) FILTER(WHERE NOT has_ppe) AS ppe_violations FROM workers WHERE site_id=$1", site)
    score = min(100, int(row["critical_alerts"]) * 20 + int(wrow["ppe_violations"]) * 3)
    return {"siteId": site, "score": score, **dict(row), **dict(wrow), "generatedAt": datetime.utcnow().isoformat()}


# AI — Gemini NLP Query
@app.post("/api/ai/query")
async def ai_query(body: NLPQueryRequest, pool: asyncpg.Pool = Depends(get_db), user=Depends(verify_token)):
    ctx = body.sceneContext or {}
    site_id = ctx.get("siteId", "alpha")

    # Enrich with live DB data
    try:
        w_row = await pool.fetchrow(
            "SELECT COUNT(*) AS total, COUNT(*) FILTER(WHERE NOT has_ppe) AS ppe_violations FROM workers WHERE site_id=$1", site_id)
        inc_rows = await pool.fetch(
            "SELECT type,severity,zone,occurred_at FROM incidents WHERE site_id=$1 AND occurred_at > NOW()-INTERVAL '1h' ORDER BY occurred_at DESC LIMIT 5", site_id)
        ctx["db"] = {
            "totalWorkers": int(w_row["total"]),
            "ppeViolations": int(w_row["ppe_violations"]),
            "recentIncidents": [dict(r) for r in inc_rows],
        }
    except Exception as e:
        logger.warning(f"DB enrich failed: {e}")

    prompt = f"""{SYSTEM_PROMPT}

Current scene context:
{json.dumps(ctx, indent=2, default=str)}

User query: {body.query}"""

    try:
        response = gemini_model.generate_content(prompt)
        raw_text = response.text or ""
    except Exception as e:
        logger.error(f"Gemini error: {e}")
        raise HTTPException(status_code=502, detail=f"AI service error: {str(e)}")

    # Parse action block
    response_text = raw_text
    action = {"action": "none", "detail": ""}
    m = re.search(r'\{[^{}]*"action"[^{}]*\}', raw_text)
    if m:
        try:
            action = json.loads(m.group(0))
            response_text = raw_text.replace(m.group(0), "").strip()
        except Exception:
            pass

    # Audit log
    try:
        await pool.execute(
            "INSERT INTO ai_queries (user_id, query, response, action, created_at) VALUES ($1,$2,$3,$4,NOW())",
            user["id"], body.query, response_text, action.get("action"))
    except Exception as e:
        logger.warning(f"AI audit log failed: {e}")

    return {"response": response_text, "action": action}


# OSHA Reports
@app.post("/api/reports/osha300")
async def osha300(body: OSHA300Request, pool: asyncpg.Pool = Depends(get_db),
                  user=Depends(require_role(["admin", "safety"]))):
    rows = await pool.fetch(
        "SELECT i.*, w.name AS employee_name FROM incidents i LEFT JOIN workers w ON i.worker_id=w.id "
        "WHERE i.site_id=$1 AND i.occurred_at BETWEEN $2 AND $3 ORDER BY i.occurred_at DESC",
        body.siteId, body.from_date, body.to_date)
    incidents = [dict(r) for r in rows]
    recordable = [i for i in incidents if i.get("recordable")]
    return {
        "form": "OSHA-300",
        "establishment": f"SentinelBIM — Site {body.siteId.upper()}",
        "period": {"from": body.from_date, "to": body.to_date},
        "generatedAt": datetime.utcnow().isoformat(),
        "generatedBy": user.get("name"),
        "summary": {
            "totalCases": len(incidents),
            "recordableCases": len(recordable),
            "nearMissEvents": sum(1 for i in incidents if i.get("type") == "near-miss"),
            "ppeViolations": sum(1 for i in incidents if i.get("type") == "ppe"),
            "trir": round((len(recordable) / 200000) * 100 * 1000, 2) if recordable else 0.0,
        },
        "cases": incidents,
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=4000, reload=True)
