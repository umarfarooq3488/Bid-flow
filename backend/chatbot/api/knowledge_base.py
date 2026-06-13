from fastapi import APIRouter, Depends, HTTPException
from chatbot.models.api_models import KnowledgeBaseInfo, SearchQuery, SearchResponse
from chatbot.services.capability_store import get_capability_store
from chatbot.services.vector_service import get_vector_service
from middleware.auth import verify_firebase_token
import logging

router = APIRouter(
    prefix="/knowledge-base",  # Add this prefix here
    tags=["RAG"]
)

logger = logging.getLogger(__name__)


def _response(data):
    return {"success": True, "data": data, "error": None}


@router.get("/documents")
async def list_documents(user: dict = Depends(verify_firebase_token)):
    """List capability documents for the authenticated user."""
    store = await get_capability_store()
    docs = await store.list_docs(str(user["uid"]))
    return _response(docs)


@router.get("/stats")
async def get_library_stats(user: dict = Depends(verify_firebase_token)):
    """Return aggregate capability library stats for the authenticated user."""
    store = await get_capability_store()
    stats = await store.get_stats(str(user["uid"]))
    return _response(stats)


@router.delete("/documents/{document_id}")
async def delete_document(
    document_id: str,
    user: dict = Depends(verify_firebase_token),
):
    """Delete one capability document and its vector chunks."""
    namespace = str(user["uid"])
    store = await get_capability_store()
    deleted = await store.delete_doc(namespace, document_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Document not found")

    vector_service = await get_vector_service()
    await vector_service.delete_document(namespace, document_id)
    return _response(None)


@router.get("/info", response_model=KnowledgeBaseInfo)
async def get_knowledge_base_info(user: dict = Depends(verify_firebase_token)):
    """Get information about the authenticated user's knowledge base."""
    try:
        vector_service = await get_vector_service()
        info = await vector_service.get_knowledge_base_info(str(user["uid"]))

        return info

    except Exception as e:
        logger.exception("Error getting KB info")
        raise HTTPException(status_code=500, detail=f"KB info error: {e}")


@router.delete("/clear")
async def clear_knowledge_base(user: dict = Depends(verify_firebase_token)):
    """Clear the authenticated user's entire capability library."""
    try:
        namespace = str(user["uid"])
        vector_service = await get_vector_service()
        await vector_service.clear_knowledge_base(namespace)
        store = await get_capability_store()
        for doc in await store.list_docs(namespace):
            await store.delete_doc(namespace, doc.id)
        return _response(None)

    except HTTPException as http_ex:
        raise http_ex  # Re-raise HTTPExceptions

    except Exception as e:
        logger.exception("Error clearing KB")
        raise HTTPException(status_code=500, detail=f"Error clearing KB: {e}")


@router.post("/search", response_model=SearchResponse)
async def search_knowledge_base(
    search_query: SearchQuery,
    user: dict = Depends(verify_firebase_token),
):
    """Search the authenticated user's capability library."""
    try:
        vector_service = await get_vector_service()
        results = await vector_service.search_knowledge_base(search_query, str(user["uid"]))
        return results

    except Exception as e:
        logger.exception("Error searching KB")
        raise HTTPException(status_code=500, detail=f"Error searching KB: {e}")
