# Twiggy Genie Evaluation

Run the full 40-intent + security/edge-case evaluation suite against the real 120-restaurant, 3,000-dish dataset:

```bash
python evaluation/run_eval.py
```

Outputs:
- `evaluation/results.json` — machine-readable summary, security checks, and per-intent metrics.
- `docs/EVALUATION.md` — human-readable evaluation report with real measured metrics (zero fabricated numbers).

When `GOOGLE_API_KEY`, `OPENAI_API_KEY`, or `ANTHROPIC_API_KEY` is set, the suite runs in real structured tool-calling `llm` mode. Without an external key, it runs in honest `deterministic_fallback` mode and records LLM cost as `N/A`.
