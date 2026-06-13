import unittest
import io
import os
import asyncio
from unittest.mock import AsyncMock, MagicMock, patch
from fastapi.testclient import TestClient
from main import app
from chatbot.api.documents import verify_firebase_token

def _mock_user() -> dict[str, str]:
    return {"uid": "user-abc", "email": "test@example.com"}

class TestTabularUpload(unittest.TestCase):
    def setUp(self) -> None:
        async def _override_auth() -> dict[str, str]:
            return _mock_user()
        app.dependency_overrides[verify_firebase_token] = _override_auth
        self.client = TestClient(app)

        # Create store mock
        self.store_mock = MagicMock()
        self.store_mock.create_document_id.return_value = "CAP-TEST"
        self.store_mock.add_multiple_docs = AsyncMock()

    def tearDown(self) -> None:
        app.dependency_overrides.clear()

    @patch("chatbot.api.documents.get_capability_store", new_callable=AsyncMock)
    @patch("chatbot.api.documents.get_vector_service", new_callable=AsyncMock)
    def test_upload_csv_splits_into_records(self, mock_get_vector, mock_get_store):
        # Setup mocks
        mock_get_store.return_value = self.store_mock
        
        # mock_vector must be a MagicMock since it has synchronous methods like _get_vector_store
        mock_vector = MagicMock()
        mock_vector.initialize = AsyncMock()
        
        mock_vector_store = MagicMock()
        mock_vector_store.add_texts = MagicMock()
        mock_vector._get_vector_store.return_value = mock_vector_store
        mock_get_vector.return_value = mock_vector

        # Create mock CSV bytes
        csv_content = (
            "Cap ID,Domain,Project Summary,Certification,Year Completed,Contract Value,Duration (months),Client Type\n"
            "CAP-001,Cybersecurity,Setup firewall,ISO 27001,2023,PKR 15M,34,International\n"
            "CAP-002,IT Services,Server migration,None,2022,PKR 5M,12,Private Sector"
        )
        file_data = {"file": ("capabilities.csv", io.BytesIO(csv_content.encode("utf-8")), "text/csv")}

        response = self.client.post("/api/v1/knowledge-base/upload", files=file_data)
        
        # Output error details if 500
        if response.status_code == 500:
            print("Response text:", response.text)
            
        self.assertEqual(response.status_code, 200)
        res_data = response.json()["data"]
        
        # Should be a list of 2 records
        self.assertEqual(len(res_data), 2)
        self.assertEqual(res_data[0]["id"], "CAP-001")
        self.assertEqual(res_data[0]["domain"], "Cybersecurity")
        self.assertEqual(res_data[0]["project_summary"], "Setup firewall")
        self.assertEqual(res_data[0]["year_completed"], 2023)
        self.assertEqual(res_data[0]["client_type"], "International")

        self.assertEqual(res_data[1]["id"], "CAP-002")
        self.assertEqual(res_data[1]["domain"], "IT Services")
        self.assertEqual(res_data[1]["project_summary"], "Server migration")
        self.assertEqual(res_data[1]["year_completed"], 2022)
        self.assertEqual(res_data[1]["client_type"], "Private Sector")

        # Verify Pinecone call
        mock_vector_store.add_texts.assert_called_once()
        self.store_mock.add_multiple_docs.assert_awaited_once()

if __name__ == "__main__":
    unittest.main()
