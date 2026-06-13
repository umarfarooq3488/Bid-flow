import unittest
import os
from langchain.schema import Document
from chatbot.services.vector_service import VectorStoreService
from chatbot.models.api_models import FileType

class TestExcelLoader(unittest.TestCase):
    def test_load_xlsx_successfully(self):
        script_dir = os.path.dirname(os.path.abspath(__file__))
        excel_path = os.path.abspath(os.path.join(script_dir, "../../Problem#1_Sample_Datasets (TEKROWE).xlsx"))
        
        self.assertTrue(os.path.exists(excel_path), f"Excel file not found at: {excel_path}")
        
        service = VectorStoreService()
        documents = service._load_document(excel_path, FileType.XLSX)
        
        # Verify document objects are loaded
        self.assertGreater(len(documents), 0)
        
        # Verify that we extracted rows from the capability library sheet
        cap_docs = [doc for doc in documents if "Cap ID" in doc.page_content]
        self.assertGreater(len(cap_docs), 0, "No capability library documents were extracted.")
        
        # Verify metadata source is correct
        self.assertEqual(documents[0].metadata["source"], excel_path)

    def test_tender_pdf_documents_are_chunked_page_wise(self):
        service = VectorStoreService()
        documents = [
            Document(page_content="Page one requirements " * 80, metadata={"page": 0}),
            Document(page_content="Page two requirements " * 80, metadata={"page": 1}),
        ]

        chunks = service._chunk_documents_for_storage(documents, "tender_123")
        self.assertEqual(len(chunks), 2)
        self.assertEqual(chunks[0].metadata["page"], 0)
        self.assertEqual(chunks[0].metadata["chunk_type"], "page")

    def test_capability_documents_still_use_text_splitter(self):
        service = VectorStoreService()
        documents = [
            Document(page_content="Capability record " * 500, metadata={"page": 0}),
        ]

        chunks = service._chunk_documents_for_storage(documents, "capability_library")
        self.assertGreater(len(chunks), 1)

if __name__ == "__main__":
    unittest.main()
