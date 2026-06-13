import json, os, sys
sys.path.insert(0, r'f:\Bid-and-proposal\backend')
from dotenv import load_dotenv
load_dotenv(r'f:\Bid-and-proposal\backend\.env')
from pinecone import Pinecone

pc = Pinecone(api_key=os.getenv('PINECONE_API_KEY'))
index = pc.Index(os.getenv('PINECONE_INDEX_NAME', 'bid-engine'))

# Check the specific tender from logs
for ns in ['tender_362d4df1-881b-4fdc-8002-20c3934796d5', 'tender_3af23859-31be-4eda-a96d-b54c447c6fef', 'tender_ccc44260-3729-4ae1-bd58-85c0e82cdbf2']:
    print("\n=== Namespace:", ns, "===")
    result = index.fetch(ids=['__extraction_result__'], namespace=ns)
    vectors = result.vectors or {}
    if '__extraction_result__' in vectors:
        meta = vectors['__extraction_result__'].metadata or {}
        raw = meta.get('extraction_result', '')
        data = json.loads(raw) if isinstance(raw, str) and raw else {}
        print("  HAS extraction | Tender ID:", data.get('tender_id'))
        print("  User ID:", repr(data.get('user_id')))
        print("  Title:", data.get('title'))
    else:
        print("  MISSING extraction_result!")
        # Check what vectors ARE there
        stats = index.describe_index_stats()
        ns_stats = (stats.namespaces or {}).get(ns)
        print("  Vector count:", getattr(ns_stats, 'vector_count', 0) if ns_stats else 0)
