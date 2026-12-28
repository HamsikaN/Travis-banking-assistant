import json
import sys

import faiss
from sentence_transformers import SentenceTransformer

from app.rag.common import CHUNKS_PATH, EMBEDDING_MODEL, INDEX_PATH, INFO_PATH


class RetrieverNotReady(Exception):
    pass


_state: dict = {}


def _load() -> dict:
    """Load the model and index once per process, not once per question."""
    if _state:
        return _state
    if not (INDEX_PATH.exists() and CHUNKS_PATH.exists() and INFO_PATH.exists()):
        raise RetrieverNotReady("The search index has not been built. Run: python -m app.rag.ingest")

    info = json.loads(INFO_PATH.read_text(encoding="utf-8"))
    chunks = json.loads(CHUNKS_PATH.read_text(encoding="utf-8"))
    index = faiss.read_index(str(INDEX_PATH))

    if index.ntotal != len(chunks) or index.ntotal == 0:
        raise RetrieverNotReady("The index and its metadata do not match. Re-run: python -m app.rag.ingest")
    if info["embedding_model"] != EMBEDDING_MODEL:
        raise RetrieverNotReady("The index was built with a different embedding model. Re-run ingest.")
    if any(c["faiss_id"] != i for i, c in enumerate(chunks)):
        raise RetrieverNotReady("Chunk metadata order is broken. Re-run ingest.")

    _state.update(model=SentenceTransformer(EMBEDDING_MODEL), index=index, chunks=chunks, info=info)
    return _state


def search(question: str, k: int = 5) -> list[dict]:
    question = question.strip()
    if not question:
        return []
    state = _load()
    query = state["model"].encode(
        [question], convert_to_numpy=True, normalize_embeddings=True
    ).astype("float32")

    k = min(k, state["index"].ntotal)
    scores, ids = state["index"].search(query, k)

    results = []
    for score, row in zip(scores[0], ids[0]):
        if row < 0:
            continue
        item = dict(state["chunks"][int(row)])
        item["score"] = float(score)
        results.append(item)
    return results


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    question = " ".join(sys.argv[1:]) or "How do I file a complaint with the RBI Ombudsman?"
    print(f"Question: {question}\n")
    for r in search(question):
        preview = r["text"][:220].replace("\n", " ")
        print(f"{r['score']:.3f} | {r['filename']} | page {r['page_number']}")
        print(f"      {preview}...\n")