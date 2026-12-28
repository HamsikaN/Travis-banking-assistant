from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[2]

RAW_DOCS_DIR = BACKEND_DIR / "data" / "raw_documents"
MANIFEST_PATH = RAW_DOCS_DIR / "manifest.csv"
PROCESSED_DIR = BACKEND_DIR / "data" / "processed"

INDEX_DIR = BACKEND_DIR / "data" / "vector_index"
INDEX_PATH = INDEX_DIR / "faiss.index"
CHUNKS_PATH = INDEX_DIR / "chunks.json"
INFO_PATH = INDEX_DIR / "index_info.json"

EMBEDDING_MODEL = "sentence-transformers/all-MiniLM-L6-v2"
CHUNK_TOKENS = 200
CHUNK_OVERLAP = 0