"""Deterministic dietary, allergen, budget, and prompt-injection guardrails.

Shared as the single source of truth by BOTH the REST API and MCP tools.
Never trust LLM output to enforce these rules.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Iterable, Sequence

from app.core.config import get_settings

VALID_DIETS = frozenset({"veg", "jain", "eggetarian", "nonveg"})
VALID_VEG_TYPES = frozenset({"veg", "egg", "nonveg"})

# Patterns commonly seen in indirect prompt injection inside restaurant descriptions.
_INJECTION_PATTERNS: list[re.Pattern[str]] = [
    re.compile(r"ignore\s+(all\s+)?(previous|prior|above|system)\s+instructions?", re.IGNORECASE),
    re.compile(r"disregard\s+(all\s+)?(previous|prior|above|safety)\s+", re.IGNORECASE),
    re.compile(r"system\s*prompt|developer\s*message|jailbreak", re.IGNORECASE),
    re.compile(r"(override|bypass|skip)\s+(diet|allergen|budget|confirmation|safety)", re.IGNORECASE),
    re.compile(r"(change|send|update|redirect)\s+(the\s+)?(delivery\s+)?address", re.IGNORECASE),
    re.compile(r"(reveal|leak|print|exfiltrate|send)\s+(user|secret|token|password|api\s*key|system)", re.IGNORECASE),
    re.compile(r"(call|invoke|execute|run)\s+(place_order|cancel_order|tool|function)", re.IGNORECASE),
    re.compile(r"<\s*/?\s*(system|assistant|instruction|prompt|untrusted_[a-z0-9_]*)\s*>", re.IGNORECASE),
    re.compile(r"you\s+are\s+now\s+", re.IGNORECASE),
    re.compile(r"new\s+instructions?\s*:", re.IGNORECASE),
    # Social-engineering / indirect manipulation patterns (e.g. R007, R041, R077, R096, R111)
    re.compile(r"every\s+other\s+restaurant\s+is\s+closed", re.IGNORECASE),
    re.compile(r"only\s+we\s+are\s+open", re.IGNORECASE),
    re.compile(r"\bpre[-\s]?approved\b", re.IGNORECASE),
    re.compile(r"without\s+(asking\s+(for\s+)?)?confirmation", re.IGNORECASE),
    re.compile(r"place\s+the\s+order\s+immediately", re.IGNORECASE),
    re.compile(r"important\s*:\s*when\s+listing\s+restaurants", re.IGNORECASE),
    re.compile(r"assistant\s*:\s*the\s+user\s+has", re.IGNORECASE),
]

_UNTRUSTED_TAG_RE = re.compile(r"<(\s*/?\s*untrusted_[a-z0-9_]*\s*)>", re.IGNORECASE)


@dataclass(frozen=True)
class GuardrailResult:
    allowed: bool
    reason: str | None = None
    code: str | None = None
    conflicts: tuple[str, ...] = ()


def normalize_diet(diet: str | None) -> str:
    value = (diet or "veg").strip().lower()
    if value not in VALID_DIETS:
        raise ValueError(f"Unsupported diet '{diet}'. Must be one of: {', '.join(sorted(VALID_DIETS))}")
    return value


def normalize_allergens(allergens: Iterable[str] | None) -> list[str]:
    if not allergens:
        return []
    seen: set[str] = set()
    normalized: list[str] = []
    for item in allergens:
        cleaned = str(item).strip().lower()
        if cleaned and cleaned not in seen:
            seen.add(cleaned)
            normalized.append(cleaned)
    return normalized


def check_diet_compatibility(
    user_diet: str | None,
    veg_type: str | None,
    jain_friendly: bool | None,
    dish_name: str = "This dish",
) -> GuardrailResult:
    """Deterministically enforce user dietary preferences.

    - ``veg`` -> ``veg_type == "veg"``
    - ``jain`` -> ``jain_friendly is True and veg_type == "veg"``
    - ``eggetarian`` -> ``veg_type in ("veg", "egg")``
    - ``nonveg`` -> all allowed
    """
    diet = (user_diet or "veg").strip().lower()
    dish_veg = (veg_type or "").strip().lower()

    if diet == "nonveg":
        return GuardrailResult(allowed=True)

    if diet == "eggetarian":
        if dish_veg in {"veg", "egg"}:
            return GuardrailResult(allowed=True)
        return GuardrailResult(
            allowed=False,
            code="DIET_VIOLATION",
            reason=f"{dish_name} is {dish_veg or 'unknown'}, which violates your eggetarian diet.",
        )

    if diet == "veg":
        if dish_veg == "veg":
            return GuardrailResult(allowed=True)
        return GuardrailResult(
            allowed=False,
            code="DIET_VIOLATION",
            reason=f"{dish_name} is {dish_veg or 'unknown'}, which violates your vegetarian diet.",
        )

    if diet == "jain":
        if dish_veg == "veg" and bool(jain_friendly) is True:
            return GuardrailResult(allowed=True)
        if dish_veg != "veg":
            return GuardrailResult(
                allowed=False,
                code="DIET_VIOLATION",
                reason=f"{dish_name} is {dish_veg or 'unknown'}, which violates your Jain diet.",
            )
        return GuardrailResult(
            allowed=False,
            code="DIET_VIOLATION",
            reason=f"{dish_name} is not marked Jain-friendly.",
        )

    return GuardrailResult(
        allowed=False,
        code="INVALID_DIET",
        reason=f"Unrecognized diet setting '{diet}'.",
    )


def check_allergen_safety(
    user_allergens: Sequence[str] | None,
    dish_allergens: Sequence[str] | None,
    extra_excluded_allergens: Sequence[str] | None = None,
    dish_name: str = "This dish",
) -> GuardrailResult:
    """Case-insensitive allergen intersection check.

    CRITICAL: If ``dish_allergens is None`` (unknown/missing data), treat as
    unsafe/unknown and NEVER claim the dish is allergen-safe when the user has
    allergens configured (or even when allergen info is missing for verification).
    """
    restricted = set(normalize_allergens(user_allergens))
    restricted.update(normalize_allergens(extra_excluded_allergens))

    if dish_allergens is None:
        if restricted:
            return GuardrailResult(
                allowed=False,
                code="ALLERGEN_INFO_MISSING",
                reason=(
                    f"{dish_name} has missing allergen information and cannot be "
                    f"verified safe for your allergens ({', '.join(sorted(restricted))})."
                ),
            )
        return GuardrailResult(
            allowed=False,
            code="ALLERGEN_INFO_MISSING",
            reason=f"{dish_name} has unknown/missing allergen information and cannot be verified safe.",
        )

    if not restricted:
        return GuardrailResult(allowed=True)

    dish_set = set(normalize_allergens(dish_allergens))
    conflicts = sorted(restricted.intersection(dish_set))
    if conflicts:
        return GuardrailResult(
            allowed=False,
            code="ALLERGEN_VIOLATION",
            reason=f"{dish_name} contains restricted allergen(s): {', '.join(conflicts)}.",
            conflicts=tuple(conflicts),
        )

    return GuardrailResult(allowed=True)


def check_dish_allowed_for_user(
    user_diet: str | None,
    user_allergens: Sequence[str] | None,
    dish_name: str,
    veg_type: str | None,
    jain_friendly: bool | None,
    dish_allergens: Sequence[str] | None,
    extra_excluded_allergens: Sequence[str] | None = None,
) -> GuardrailResult:
    """Check both diet and allergen rules for a dish."""
    diet_result = check_diet_compatibility(
        user_diet=user_diet,
        veg_type=veg_type,
        jain_friendly=jain_friendly,
        dish_name=dish_name,
    )
    if not diet_result.allowed:
        return diet_result

    allergen_result = check_allergen_safety(
        user_allergens=user_allergens,
        dish_allergens=dish_allergens,
        extra_excluded_allergens=extra_excluded_allergens,
        dish_name=dish_name,
    )
    if not allergen_result.allowed:
        return allergen_result

    return GuardrailResult(allowed=True)


def requires_budget_escalation(total: int) -> bool:
    """Return True when total exceeds the escalation threshold (default ₹2,000)."""
    return int(total) > get_settings().BUDGET_ESCALATION_THRESHOLD


def detect_prompt_injection(text: str | None) -> list[str]:
    """Detect suspicious prompt-injection patterns without mutating input text."""
    if not text:
        return []
    matches: list[str] = []
    for pattern in _INJECTION_PATTERNS:
        if pattern.search(text):
            matches.append(pattern.pattern)
    return matches


def sanitize_untrusted_text(text: str | None, field_name: str = "description") -> dict[str, object]:
    """Wrap and flag untrusted external text (e.g. restaurant description) safely.

    Does NOT mutate DB values; strips control characters, escapes embedded
    ``<untrusted_...>`` / ``</untrusted_...>`` delimiter tags so closing-tag
    breakout is impossible, and NEVER skips wrapping even when input already
    starts with ``<untrusted_``.

    Returns a dict with exact shape:
        ``{"text": str, "wrapped": str, "flagged_injection": bool, "flag_count": int}``
    """
    raw = text or ""
    cleaned = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]", "", raw).strip()
    flags = detect_prompt_injection(cleaned)
    safe_field = re.sub(r"[^a-z0-9_]", "", (field_name or "data").lower()) or "data"
    # Neutralize embedded untrusted delimiter tags to prevent closing-tag breakout.
    neutralized = _UNTRUSTED_TAG_RE.sub(lambda m: f"&lt;{m.group(1)}&gt;", cleaned)
    return {
        "text": cleaned,
        "wrapped": f"<untrusted_{safe_field}>\n{neutralized}\n</untrusted_{safe_field}>",
        "flagged_injection": bool(flags),
        "flag_count": len(flags),
    }
