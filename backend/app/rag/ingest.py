import csv
import hashlib
import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

import faiss
from langchain_text_splitters import RecursiveCharacterTextSplitter
from pypdf import PdfReader
from sentence_transformers import SentenceTransformer
from sqlalchemy import select

from app.db.models import Document
from app.db.session import SessionLocal
from app.rag.common import (
    CHUNK_OVERLAP,
    CHUNK_TOKENS,
    CHUNKS_PATH,
    EMBEDDING_MODEL,
    INDEX_DIR,
    INDEX_PATH,
    INFO_PATH,
    MANIFEST_PATH,
    PROCESSED_DIR,
    RAW_DOCS_DIR,
)

MIN_PAGE_CHARS = 30  # pages with less text than this are reported as skipped


def sha256_of(path: Path) -> str:
    digest = hashlib.sha256()
    with open(path, "rb") as f:
        for block in iter(lambda: f.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def clean_text(text: str) -> str:
    """Whitespace normalisation only. Never removes numbers, dates or labels."""
    text = text.replace("\x00", " ").replace("\r\n", "\n").replace("\r", "\n")
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r" ?\n ?", "\n", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def extract_pages(path: Path):
    reader = PdfReader(str(path))
    pages, skipped = [], []
    for number, page in enumerate(reader.pages, start=1):
        text = clean_text(page.extract_text() or "")
        if len(text) < MIN_PAGE_CHARS:
            skipped.append(number)
        else:
            pages.append((number, text))
    return pages, skipped, len(reader.pages)


def read_manifest():
    with open(MANIFEST_PATH, encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))


def get_or_create_document(db, row, checksum) -> str:
    doc = db.scalar(select(Document).where(Document.checksum == checksum))
    if doc is None:
        doc = Document(
            filename=row["filename"],
            title=row["title"],
            source_url=row["source_url"],
            checksum=checksum,
        )
        db.add(doc)
        db.flush()
    return str(doc.id)


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    rows = read_manifest()
    if not rows:
        print("manifest.csv has no rows.")
        return

    print("Loading embedding model (first run downloads about 90 MB)...")
    model = SentenceTransformer(EMBEDDING_MODEL)
    print(f"Embedding model reads at most {model.max_seq_length} tokens per text.")

    tokenizer = model.tokenizer
    tokenizer.model_max_length = 10**6  # silence the long-text warning

    def count_tokens(text: str) -> int:
        return len(tokenizer.encode(text, add_special_tokens=False))

    splitter = RecursiveCharacterTextSplitter(
        chunk_size=CHUNK_TOKENS,
        chunk_overlap=CHUNK_OVERLAP,
        length_function=count_tokens,
    )

    chunks, page_dump, doc_infos = [], [], []
    seen_checksums = set()

    db = SessionLocal()
    try:
        for row in rows:
            path = RAW_DOCS_DIR / row["filename"]
            if not path.exists():
                print(f"WARNING: {row['filename']} listed in manifest but file not found. Skipped.")
                continue

            checksum = sha256_of(path)
            if checksum in seen_checksums:
                print(f"WARNING: {row['filename']} is a duplicate of an earlier file. Skipped.")
                continue
            seen_checksums.add(checksum)

            document_id = get_or_create_document(db, row, checksum)
            pages, skipped, total_pages = extract_pages(path)

            doc_chunk_count = 0
            for page_number, text in pages:
                page_dump.append({"filename": row["filename"], "page": page_number, "text": text})
                for n, piece in enumerate(splitter.split_text(text), start=1):
                    chunks.append(
                        {
                            "chunk_id": f"{path.stem}-p{page_number}-c{n}",
                            "document_id": document_id,
                            "filename": row["filename"],
                            "title": row["title"],
                            "publisher": row["publisher"],
                            "source_url": row["source_url"],
                            "effective_date": row["effective_date"],
                            "page_number": page_number,
                            "section_heading": "",
                            "ocr_used": False,
                            "token_count": count_tokens(piece),
                            "text": piece,
                        }
                    )
                    doc_chunk_count += 1

            doc_infos.append({"filename": row["filename"], "checksum": checksum, "chunks": doc_chunk_count})
            print(
                f"{row['filename']}: {total_pages} pages, {len(pages)} with text, "
                f"{doc_chunk_count} chunks"
                + (f", skipped near-empty pages {skipped}" if skipped else "")
            )
        db.commit()
    finally:
        db.close()

    if not chunks:
        print("No text was extracted, so no index was built.")
        return

    for i, chunk in enumerate(chunks):
        chunk["faiss_id"] = i  # explicit link: FAISS row i is chunks[i]

    print(f"Embedding {len(chunks)} chunks...")
    vectors = model.encode(
        [c["text"] for c in chunks],
        convert_to_numpy=True,
        normalize_embeddings=True,
        batch_size=32,
        show_progress_bar=True,
    ).astype("float32")

    index = faiss.IndexFlatIP(vectors.shape[1])
    index.add(vectors)
    assert index.ntotal == len(chunks)

    INDEX_DIR.mkdir(parents=True, exist_ok=True)
    PROCESSED_DIR.mkdir(parents=True, exist_ok=True)

    faiss.write_index(index, str(INDEX_PATH))
    CHUNKS_PATH.write_text(json.dumps(chunks, ensure_ascii=False, indent=1), encoding="utf-8")
    (PROCESSED_DIR / "pages.json").write_text(
        json.dumps(page_dump, ensure_ascii=False, indent=1), encoding="utf-8"
    )
    token_counts = [c["token_count"] for c in chunks]
    INFO_PATH.write_text(
        json.dumps(
            {
                "built_at": datetime.now(timezone.utc).isoformat(),
                "embedding_model": EMBEDDING_MODEL,
                "dimension": int(vectors.shape[1]),
                "chunk_tokens": CHUNK_TOKENS,
                "chunk_overlap": CHUNK_OVERLAP,
                "num_chunks": len(chunks),
                "documents": doc_infos,
            },
            indent=2,
        ),
        encoding="utf-8",
    )

    print(
        f"Done. {len(chunks)} chunks indexed. Chunk size in tokens: "
        f"average {sum(token_counts) // len(token_counts)}, largest {max(token_counts)}."
    )
    print(f"Index saved in {INDEX_DIR}")


if __name__ == "__main__":
    main()