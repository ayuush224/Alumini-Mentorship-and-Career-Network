"""API routes for semantic mentor search, profile embedding sync, and model health."""

from __future__ import annotations

import logging
from typing import Any

from fastapi import APIRouter, HTTPException, Request

from app.models.profile import (
    EmbeddingVectorResponse,
    MentorSearchRequest,
    MentorSearchResponse,
    MentorSyncRequest,
    TextEmbedRequest,
)
from app.services.embedding_service import EmbeddingService
from app.services.recommendation_service import RecommendationService

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api", tags=["mentors", "embeddings"])


def _get_services(request: Request) -> tuple[EmbeddingService, RecommendationService]:
    emb: EmbeddingService | None = getattr(request.app.state, "embedding_service", None)
    rec: RecommendationService | None = getattr(request.app.state, "recommendation_service", None)
    if emb is None or rec is None:
        raise HTTPException(
            status_code=503,
            detail="Embedding and recommendation services are not initialized.",
        )
    return emb, rec


@router.get("/health")
def health_check(request: Request) -> dict[str, Any]:
    emb: EmbeddingService | None = getattr(request.app.state, "embedding_service", None)
    rec: RecommendationService | None = getattr(request.app.state, "recommendation_service", None)
    db_counts = rec.db.count_mentors() if rec is not None else {"total_mentors": 0, "embedded_mentors": 0}
    return {
        "status": "ok" if (emb is not None and emb.is_loaded) else "degraded",
        "model_loaded": bool(emb and emb.is_loaded),
        "model_info": emb.get_model_info() if emb else None,
        "database": db_counts,
    }


@router.get("/model-info")
def model_info(request: Request) -> dict[str, Any]:
    emb, _ = _get_services(request)
    return emb.get_model_info()


@router.post("/mentors/search", response_model=MentorSearchResponse)
def search_mentors(payload: MentorSearchRequest, request: Request) -> MentorSearchResponse:
    _, rec = _get_services(request)
    try:
        return rec.search_mentors(payload)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Error during mentor semantic search")
        raise HTTPException(status_code=500, detail="Internal error during mentor search.") from exc


@router.post("/mentors/sync")
def sync_mentors(payload: MentorSyncRequest, request: Request) -> dict[str, Any]:
    """Upsert mentor profiles into SQLite and update embeddings only when profile text or model changed."""
    emb, rec = _get_services(request)
    synced_count = 0
    reembedded_count = 0
    results: list[dict[str, Any]] = []

    try:
        for mentor in payload.mentors:
            res = rec.db.upsert_mentor_profile(
                mentor.model_dump(),
                emb,
                force_reembed=payload.force_reembed,
            )
            synced_count += 1
            if res["reembedded"]:
                reembedded_count += 1
            results.append(res)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Error syncing mentor profiles")
        raise HTTPException(status_code=500, detail="Failed to sync mentor profiles.") from exc

    return {
        "synced": synced_count,
        "reembedded": reembedded_count,
        "skipped_unchanged": synced_count - reembedded_count,
        "results": results,
    }


@router.post("/mentors/reembed")
def reembed_mentors(request: Request, force: bool = False) -> dict[str, Any]:
    """Batch re-embed outdated or missing mentor profiles in SQLite."""
    emb, rec = _get_services(request)
    stats = rec.db.reembed_outdated_profiles(emb, force=force)
    return {"status": "ok", **stats}


@router.post("/embeddings/query", response_model=EmbeddingVectorResponse)
def embed_query_endpoint(payload: TextEmbedRequest, request: Request) -> EmbeddingVectorResponse:
    emb, _ = _get_services(request)
    try:
        vec = emb.embed_query(payload.text)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    return EmbeddingVectorResponse(
        embedding=vec.tolist(),
        dimension=int(vec.shape[0]),
        dtype=str(vec.dtype),
        model_name=emb.model_name,
        query_instruction_applied=True,
    )


@router.post("/embeddings/document", response_model=EmbeddingVectorResponse)
def embed_document_endpoint(payload: TextEmbedRequest, request: Request) -> EmbeddingVectorResponse:
    emb, _ = _get_services(request)
    try:
        vec = emb.embed_document(payload.text)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    return EmbeddingVectorResponse(
        embedding=vec.tolist(),
        dimension=int(vec.shape[0]),
        dtype=str(vec.dtype),
        model_name=emb.model_name,
        query_instruction_applied=False,
    )
