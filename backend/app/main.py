import asyncio
import logging
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from .api.routes import router
from .services.tracker import start_tracker
from .services.scanner import start_scanner
from .models.database import init_db

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s  %(levelname)-8s  %(name)s  %(message)s",
)

app = FastAPI(
    title="Polymarket Whale Tracker",
    description="Track top Polymarket wallets and copy their trades",
    version="1.0.0",
)

from .core.config import settings as _settings

_origins = _settings.ALLOWED_ORIGINS.split()

app.add_middleware(
    CORSMiddleware,
    allow_origins=_origins,
    allow_origin_regex=r"https://.*\.vercel\.app",  # all Vercel preview URLs
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(router, prefix="/api")


@app.on_event("startup")
async def startup():
    init_db()
    asyncio.create_task(start_tracker())
    asyncio.create_task(start_scanner())


@app.get("/health")
async def health():
    return {"status": "ok"}
