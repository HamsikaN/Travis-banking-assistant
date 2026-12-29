import json
from pathlib import Path

root = Path(__file__).resolve().parents[2] / "experiments" / "results"
files = sorted(root.glob("baseline_fixed200_no_overlap_*.json"))
data = json.loads(files[-1].read_text(encoding="utf-8"))

rows = data["per_question"]
answerable = [r for r in rows if r["answerable"]]
unanswerable = [r for r in rows if not r["answerable"]]

print("Unanswerable questions and their best score:")
for r in sorted(unanswerable, key=lambda r: r["top_score"]):
    top = r["retrieved"][0]
    print(f"  {r['top_score']:.3f}  {r['question']}  -> {top['filename']} p{top['page']}")

print("\nThreshold   refused (unanswerable)   wrongly refused (answerable)")
for t in [0.35, 0.40, 0.45, 0.50, 0.55, 0.60]:
    good = sum(r["top_score"] < t for r in unanswerable)
    bad = sum(r["top_score"] < t for r in answerable)
    print(f"  {t:.2f}        {good} of {len(unanswerable)}                    {bad} of {len(answerable)}")