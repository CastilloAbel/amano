from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.auth import router as auth_router
from app.api.catalog import router as catalog_router
from app.api.health import router as health_router
from app.api.inventory import router as inventory_router
from app.api.transactions import router as transactions_router
from app.core.config import settings
from app.core.security import get_current_user

app = FastAPI(
    title="A Mano API",
    version="0.1.0",
    docs_url="/docs" if settings.api_host == "127.0.0.1" else None,
    redoc_url=None,
    openapi_url="/openapi.json" if settings.api_host == "127.0.0.1" else None,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Idempotency-Key"],
)

app.include_router(health_router, prefix="/api/v1")
app.include_router(auth_router, prefix="/api/v1")
app.include_router(catalog_router, prefix="/api/v1")
app.include_router(inventory_router, prefix="/api/v1")
app.include_router(transactions_router, prefix="/api/v1")


@app.get("/api/v1/protected", dependencies=[Depends(get_current_user)])
def protected() -> dict[str, str]:
    return {"status": "autorizado"}
