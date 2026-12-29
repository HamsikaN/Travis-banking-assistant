import hashlib
import json
import subprocess
import sys
import time
from collections import defaultdict
from datetime import datetime, timezone

from app.rag.common import BACKEND_DIR, INFO_PATH
from app.rag.retriever import search

try:
    from app.rag.generator import MIN_TOP_SCORE
except ImportError:
    MIN_TOP_SCORE = 0.40

K = 5
EVAL_PATH = BACKEND_DIR / "data" / "evaluation" / "eval_questions.jsonl"
RESULTS_DIR = BACKEND_DIR.parent / "experiments" / "results"


def load_questions():
    with open(EVAL_PATH, encoding="utf-8") as f:
        return [json.loads(line) for line in f if line.strip()]


def is_relevant(chunk, expected):
    for item in expected:
        if chunk["filename"] == item["filename"] and (
            not item["pages"] or chunk["page_number"] in item["pages"]
        ):
            return True
    return False


def expected_items(expected):
    """One item per expected page, or one item for a whole document when no pages are listed."""
    items = []
    for entry in expected:
        if entry["pages"]:
            items += [(entry["filename"], p) for p in entry["pages"]]
        else:
            items.append((entry["filename"], None))
    return items


def item_found(item, chunks):
    filename, page = item
    return any(
        c["filename"] == filename and (page is None or c["page_number"] == page) for c in chunks
    )


def mean(values):
    return sum(values) / len(values) if values else 0.0


def git_commit():
    try:
        return subprocess.check_output(
            ["git", "rev-parse", "--short", "HEAD"],
            cwd=BACKEND_DIR, text=True, stderr=subprocess.DEVNULL,
        ).strip()
    except Exception:
        return "unknown"


def evaluate(name):
    questions = load_questions()
    search("warm up", k=1)  # loads the model so it does not distort timing

    records = []
    for q in questions:
        start = time.perf_counter()
        results = search(q["question"], k=K)
        latency_ms = (time.perf_counter() - start) * 1000
        top_score = results[0]["score"] if results else 0.0

        record = {
            "question_id": q["question_id"],
            "question": q["question"],
            "category": q["category"],
            "answerable": q["answerable"],
            "top_score": round(top_score, 3),
            "latency_ms": round(latency_ms, 1),
            "retrieved": [
                {
                    "chunk_id": c["chunk_id"],
                    "filename": c["filename"],
                    "page": c["page_number"],
                    "score": round(c["score"], 3),
                }
                for c in results
            ],
        }
        if q["answerable"]:
            flags = [is_relevant(c, q["expected"]) for c in results]
            items = expected_items(q["expected"])
            first = next((i for i, flag in enumerate(flags, start=1) if flag), None)
            record.update(
                hit=any(flags),
                precision=sum(flags) / K,
                recall=sum(item_found(it, results) for it in items) / len(items),
                rr=(1 / first) if first else 0.0,
                false_refusal=top_score < MIN_TOP_SCORE,
            )
        else:
            record["correct_refusal"] = top_score < MIN_TOP_SCORE
        records.append(record)

    answerable = [r for r in records if r["answerable"]]
    unanswerable = [r for r in records if not r["answerable"]]

    def summarise(rows):
        return {
            "questions": len(rows),
            "hit_at_5": round(mean([r["hit"] for r in rows]), 3),
            "precision_at_5": round(mean([r["precision"] for r in rows]), 3),
            "recall_at_5": round(mean([r["recall"] for r in rows]), 3),
            "mrr": round(mean([r["rr"] for r in rows]), 3),
        }

    overall = summarise(answerable)
    by_category = defaultdict(list)
    for r in answerable:
        by_category[r["category"]].append(r)
    categories = {cat: summarise(rows) for cat, rows in sorted(by_category.items())}

    refusal = {
        "unanswerable_questions": len(unanswerable),
        "correctly_refused": sum(r["correct_refusal"] for r in unanswerable),
        "answerable_questions": len(answerable),
        "wrongly_refused": sum(r["false_refusal"] for r in answerable),
        "threshold": MIN_TOP_SCORE,
    }
    latency = {"mean_search_ms": round(mean([r["latency_ms"] for r in records]), 1)}

    info = json.loads(INFO_PATH.read_text(encoding="utf-8"))
    metadata = {
        "experiment_id": name,
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "git_commit": git_commit(),
        "k": K,
        "embedding_model": info["embedding_model"],
        "similarity": "cosine (normalised vectors, inner product)",
        "chunking": {"tokens": info["chunk_tokens"], "overlap": info["chunk_overlap"]},
        "num_chunks": info["num_chunks"],
        "documents": info["documents"],
        "eval_file_sha256": hashlib.sha256(EVAL_PATH.read_bytes()).hexdigest(),
        "reranker": None,
    }

    RESULTS_DIR.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    out_path = RESULTS_DIR / f"{name}_{stamp}.json"
    out_path.write_text(
        json.dumps(
            {
                "metadata": metadata,
                "overall": overall,
                "by_category": categories,
                "refusal": refusal,
                "latency": latency,
                "per_question": records,
            },
            ensure_ascii=False,
            indent=1,
        ),
        encoding="utf-8",
    )

    line = "{:<14}{:>5}{:>9}{:>8}{:>8}{:>8}"
    print(f"\nExperiment: {name}   (chunks: {info['num_chunks']}, size {info['chunk_tokens']} tokens)\n")
    print(line.format("Group", "n", "Hit@5", "Prec@5", "Rec@5", "MRR"))
    for label, s in [("OVERALL", overall)] + list(categories.items()):
        print(line.format(label, s["questions"], s["hit_at_5"], s["precision_at_5"], s["recall_at_5"], s["mrr"]))
    print(
        f"\nUnanswerable questions refused: {refusal['correctly_refused']} of {refusal['unanswerable_questions']}"
        f"\nAnswerable questions wrongly refused: {refusal['wrongly_refused']} of {refusal['answerable_questions']}"
        f"   (threshold {MIN_TOP_SCORE})"
        f"\nMean search time: {latency['mean_search_ms']} ms"
    )
    print("\nQuestions where the right page was NOT in the top 5:")
    for r in answerable:
        if not r["hit"]:
            print(f"  {r['question_id']} [{r['category']}] {r['question']}  (top score {r['top_score']})")
    print(f"\nSaved: {out_path}")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    evaluate(sys.argv[1] if len(sys.argv) > 1 else "baseline")