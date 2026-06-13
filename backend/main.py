from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
import logging
from datetime import datetime
import uvicorn
from dotenv import load_dotenv

# RAG chatbot imports — KEEP
from chatbot.api.documents import router as documents_router
from chatbot.api.knowledge_base import router as kb_router
from chatbot.api.tender import router as tender_router
from chatbot.core.config import settings

# Auth middleware
from middleware.auth import initialize_firebase

# Vector service pre-warming
from chatbot.services.vector_service import get_vector_service

# Load environment variables
load_dotenv()
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Initialize FastAPI
app = FastAPI(
    title="BidFlow API",
    description="AI-Powered Bid & Proposal Response Engine",
    version="1.0.0",
)

# --- CORS ---
if settings.cors_origins:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=settings.cors_allow_credentials,
        allow_methods=settings.cors_allow_methods,
        allow_headers=settings.cors_allow_headers,
    )


# --- Startup event ---
@app.on_event("startup")
async def startup_event():
    initialize_firebase()
    # Pre-warm the vector service (creates shared index if needed)
    await get_vector_service()
    logger.info("✅ BidFlow API startup complete")


# --- Global exception handler ---
@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logger.error(f"Unhandled exception: {exc}", exc_info=True)
    return JSONResponse(
        status_code=500,
        content={"success": False, "error": str(exc)},
    )


# --- Routers ---
# Capability library (existing RAG document upload & knowledge base management)
app.include_router(documents_router, prefix="/api/v1", tags=["capability-library"])
app.include_router(kb_router, prefix="/api/v1", tags=["capability-library"])

# Tender routes (new — scaffold, filled by F3-F7)
app.include_router(tender_router, prefix="/api/v1", tags=["tender"])


# --- Health routes ---
@app.get("/")
async def root():
    return {"message": "BidFlow API running", "version": "1.0.0"}


@app.get("/health")
async def health_check():
    return {"status": "healthy", "timestamp": datetime.now().isoformat()}


if __name__ == "__main__":
    import os

    port = int(os.environ.get("PORT", 8000))
    uvicorn.run("main:app", host="0.0.0.0", port=port)
