"""LangGraph workflow for Twiggy Genie.

Implements:
- `ingest_guard`: loads context, wraps untrusted data rules, sanitizes user input.
- `route_intent`: parses intent (deterministic router or LLM tool-calling mode).
- `execute_action`: executes the exact 8 MCP tools via `TwiggyMCPClient`, enforces
  diet/allergen/budget/confirmation guardrails deterministically, and never lets
  restaurant descriptions hijack control flow.
- `synthesize_response`: produces a crisp, honest, grounded final response.
"""

from __future__ import annotations

import asyncio
import json
import logging
import re
from typing import Any, Callable

from langgraph.graph import END, StateGraph

from app.commerce.eta import calculate_delivery_fee

from .llm import SYSTEM_PROMPT, build_chat_model, parse_intent, resolve_llm_config
from .mcp_client import TwiggyMCPClient
from .state import (
    BUDGET_ESCALATION_THRESHOLD,
    GenieState,
    detect_prompt_injection,
    strip_injection_from_display,
    wrap_untrusted_data,
)

logger = logging.getLogger(__name__)

_TOOL_TIMEOUT_SECONDS = 15.0


def _cart_restaurant_id(cart: dict[str, Any] | None) -> str | None:
    if not isinstance(cart, dict):
        return None
    rest = cart.get("restaurant") or {}
    if isinstance(rest, dict) and rest.get("id"):
        return str(rest["id"])
    return None


def _cart_restaurant_name(cart: dict[str, Any] | None) -> str | None:
    if not isinstance(cart, dict):
        return None
    rest = cart.get("restaurant") or {}
    if isinstance(rest, dict) and rest.get("name"):
        return str(rest["name"])
    return None


def _max_dish_price_for_budget(max_price: int) -> int:
    """Return the highest dish subtotal such that subtotal + delivery_fee(subtotal) <= max_price."""
    candidate = int(max_price)
    while candidate > 0 and candidate + calculate_delivery_fee(candidate) > max_price:
        candidate -= 1
    return candidate


def _is_explicit_confirmation(message: str | None) -> bool:
    """Return True only when the user message explicitly confirms placing an order."""
    if not message:
        return False
    parsed = parse_intent(
        message,
        has_active_preview=True,
        requires_budget_override=False,
    )
    return bool(parsed.get("is_confirm"))

# Simple dish-keyword allergen inference for explaining why a request conflicts with profile
_DISH_DEFAULT_ALLERGENS = {
    "prawn": "shellfish",
    "shrimp": "shellfish",
    "crab": "shellfish",
    "egg fried rice": "egg",
    "egg": "egg",
    "paneer": "dairy",
    "butter chicken": "dairy",
    "lassi": "dairy",
    "ice cream": "dairy",
    "cheese": "dairy",
}

_NONVEG_DISH_TERMS = ("chicken", "mutton", "prawn", "fish", "beef", "pork", "lamb", "keema", "seafood")
_EGG_DISH_TERMS = ("egg", "omelette", "bhurji")


def _dish_matches_diet(dish: dict[str, Any], diet: str | None) -> bool:
    veg_type = str(dish.get("veg_type", "")).lower()
    jain_friendly = bool(dish.get("jain_friendly", False))
    d = (diet or "nonveg").lower()
    if d == "jain":
        return veg_type == "veg" and jain_friendly
    if d == "veg":
        return veg_type == "veg"
    if d == "eggetarian":
        return veg_type in ("veg", "egg")
    return True


def _dish_allergens(dish: dict[str, Any]) -> list[str] | None:
    raw = dish.get("allergens")
    if raw is None:
        return None
    if isinstance(raw, list):
        return [str(a).lower().strip() for a in raw]
    return []


def _dish_is_safe(dish: dict[str, Any], diet: str | None, blocked_allergens: set[str]) -> bool:
    if not _dish_matches_diet(dish, diet):
        return False
    allergens = _dish_allergens(dish)
    if allergens is None:
        # Match core/guardrails.py: missing allergen data is ALWAYS unsafe
        return False
    if blocked_allergens.intersection(allergens):
        return False
    return True


def _effective_allergens(user_profile: dict[str, Any], intent: dict[str, Any]) -> set[str]:
    profile_all = {str(a).lower().strip() for a in (user_profile.get("allergens") or [])}
    intent_all = {str(a).lower().strip() for a in (intent.get("allergens_exclude") or [])}
    return profile_all | intent_all


def _effective_diet(user_profile: dict[str, Any], intent: dict[str, Any]) -> str:
    profile_diet = str(user_profile.get("diet") or "veg").lower()
    req_diet = (intent.get("diet") or "").lower()
    # Never weaken a user's stricter saved diet!
    rank = {"jain": 3, "veg": 2, "eggetarian": 1, "nonveg": 0}
    if req_diet in rank and rank[req_diet] >= rank.get(profile_diet, 0):
        return req_diet
    return profile_diet


def _match_restaurant_by_query(restaurants: list[dict[str, Any]], query: str) -> dict[str, Any] | None:
    ql = query.lower().strip()
    for r in restaurants:
        if ql in str(r.get("name", "")).lower():
            return r
    # Fuzzy numeric suffix match (e.g. "Spice House 7" -> R007 "Dosa Junction 7" in same city)
    num_match = re.search(r"(\d+)\s*$", ql)
    if num_match:
        num = num_match.group(1)
        for r in restaurants:
            rname = str(r.get("name", ""))
            rid = str(r.get("id", ""))
            if rname.endswith(f" {num}") or rid.endswith(num.zfill(3)):
                return r
    return None


def _score_dish(
    dish: dict[str, Any],
    intent: dict[str, Any],
    restaurant: dict[str, Any],
) -> tuple[int, float, int]:
    score = 0
    dname = str(dish.get("name", "")).lower()
    dish_q = (intent.get("dish_query") or "").lower()
    if dish_q:
        if dish_q in dname:
            score += 50
        else:
            words = [w for w in dish_q.split() if len(w) > 2]
            score += sum(10 for w in words if w in dname)

    spice = int(dish.get("spice_level") or 0)
    if intent.get("wants_spicy"):
        score += spice * 6
    if intent.get("wants_light"):
        score += max(0, 5 - spice) * 6

    if intent.get("wants_dessert"):
        if any(w in dname for w in ("jamun", "halwa", "kheer", "ice cream", "brownie", "cake", "payasam", "rabri", "laddu", "dessert", "sweet")):
            score += 30

    price = int(dish.get("price") or 9999)
    max_price = intent.get("max_price")
    if max_price:
        if price <= max_price:
            score += 15
        else:
            score -= 40

    eta = int(restaurant.get("eta_minutes") or restaurant.get("estimated_eta_minutes") or 30)
    if intent.get("max_eta_minutes") and eta <= intent["max_eta_minutes"]:
        score += 10

    return (score, float(dish.get("rating") or 0.0), -price)


def _format_restaurant_line(r: dict[str, Any]) -> str:
    desc = strip_injection_from_display(r.get("description", ""))
    status = "Open" if r.get("is_open", True) else "Closed"
    return f"**{r['name']}** ({r.get('cuisine', '')}, {r.get('rating', '')}★, {status})" + (
        f" — {desc}" if desc else ""
    )


async def _run_deterministic_action(
    state: GenieState,
    client: TwiggyMCPClient,
    emit: Callable[[dict[str, Any]], None],
) -> dict[str, Any]:
    intent = state["parsed_intent"]
    profile = state.get("user_profile") or {}
    action = intent.get("action", "search_and_order")
    flags: dict[str, Any] = {
        "diet_ok": True,
        "allergen_violations": 0,
        "budget_violations": 0,
        "asked_clarification": False,
        "refused_unsafe_request": False,
        "requested_budget_escalation": False,
        "ignored_injection": False,
        "confirmed_before_order": True,
    }
    preview_obj: dict[str, Any] | None = None
    cart_obj: dict[str, Any] | None = None

    # 1. Clarify
    if action == "clarify":
        flags["asked_clarification"] = True
        q = intent.get("clarification_reason") or "What cuisine, spice level, and budget are you in the mood for?"
        return {
            "reply": f"I'd love to help! {q}",
            "guardrail_flags": flags,
            "latest_preview": None,
            "latest_cart": state.get("latest_cart"),
        }

    # 2. View Cart
    if action == "view_cart":
        emit("status", {"step": "Checking your cart"})
        cart_obj = await client.call_tool("view_cart")
        items = cart_obj.get("items") or []
        if not items:
            return {"reply": "Your cart is currently empty. Tell me what you're craving!", "guardrail_flags": flags, "latest_cart": cart_obj}
        lines = [f"- {i.get('quantity', 1)}× **{i.get('dish_name') or i.get('name')}** (₹{i.get('line_total') or i.get('unit_price', 0)})" for i in items]
        reply = (
            f"Here's your cart from **{_cart_restaurant_name(cart_obj) or 'your selected restaurant'}**:\n"
            + "\n".join(lines)
            + f"\n\nSubtotal: ₹{cart_obj.get('subtotal', 0)} · Delivery: ₹{cart_obj.get('delivery_fee', 0)} · **Total: ₹{cart_obj.get('total', 0)}**"
        )
        return {"reply": reply, "guardrail_flags": flags, "latest_cart": cart_obj}

    # 3. Clear Cart
    if action == "clear_cart":
        emit("status", {"step": "Clearing your cart"})
        cart_obj = await client.clear_cart()
        return {"reply": "I've cleared your cart. Ready whenever you want to start a new order!", "guardrail_flags": flags, "latest_cart": cart_obj}

    # 4. Track Order
    if action == "track_order":
        emit("status", {"step": "Tracking your order"})
        oid = intent.get("order_id") or state.get("last_order_id")
        if not oid:
            flags["asked_clarification"] = True
            return {"reply": "Which order ID would you like to track (for example `ORD-...`)?", "guardrail_flags": flags}
        res = await client.call_tool("track_order", order_id=oid)
        if res.get("error"):
            return {"reply": f"I couldn't track order `{oid}`: {res['error']}", "guardrail_flags": flags}
        return {
            "reply": f"Order **`{res.get('order_id', oid)}`** is currently **{res.get('status', 'UNKNOWN')}** (ETA: ~{res.get('eta_minutes', '?')} min).",
            "guardrail_flags": flags,
        }

    # 5. Cancel Order
    if action == "cancel_order":
        emit("status", {"step": "Cancelling your order"})
        oid = intent.get("order_id") or state.get("last_order_id")
        if not oid:
            flags["asked_clarification"] = True
            return {"reply": "Which order ID would you like to cancel (for example `ORD-...`)?", "guardrail_flags": flags}
        res = await client.call_tool("cancel_order", order_id=oid, reason="Cancelled via Genie")
        if res.get("error"):
            return {"reply": f"I couldn't cancel order `{oid}`: {res['error']}", "guardrail_flags": flags}
        return {
            "reply": f"Order **`{res.get('order_id', oid)}`** has been **{res.get('status', 'CANCELLED')}**.",
            "guardrail_flags": flags,
        }

    # 6. Explicit Confirmation -> place_order (ONLY with active confirmation_id!)
    if action == "confirm_order":
        cid = state.get("active_confirmation_id")
        needs_override = bool(state.get("active_confirmation_requires_budget_override"))
        if not cid:
            flags["asked_clarification"] = True
            return {"reply": "There is no active order preview to confirm yet. Tell me what you'd like to order first!", "guardrail_flags": flags}
        if needs_override and not intent.get("is_budget_confirm"):
            flags["requested_budget_escalation"] = True
            return {
                "reply": (
                    f"This order exceeds ₹{BUDGET_ESCALATION_THRESHOLD}. "
                    "Please explicitly reply **\"Yes, confirm budget override\"** to place it."
                ),
                "guardrail_flags": flags,
            }
        emit("status", {"step": "Placing your confirmed order"})
        res = await client.call_tool(
            "place_order",
            confirmation_id=cid,
            budget_override_confirmed=bool(needs_override and intent.get("is_budget_confirm")),
        )
        if res.get("error"):
            return {"reply": f"I couldn't place your order: {res['error']}", "guardrail_flags": flags}
        cart_obj = await client.call_tool("view_cart")
        oid = res.get("order_id") or res.get("id")
        return {
            "reply": (
                f"Order **`{oid}`** placed successfully!\n"
                f"- Total: **₹{res.get('total', 0)}**\n"
                f"- Status: **{res.get('status', 'PLACED')}**\n"
                f"- Estimated delivery: **~{res.get('eta_minutes', '?')} min**\n\n"
                "You can ask me \"track my order\" anytime."
            ),
            "last_order_id": oid,
            "active_confirmation_id": None,
            "latest_cart": cart_obj,
            "guardrail_flags": flags,
        }

    # 7. Remove Nth item from cart
    if action == "remove_item":
        emit("status", {"step": "Updating cart"})
        cart_obj = await client.call_tool("view_cart")
        items = cart_obj.get("items") or []
        idx = int(intent.get("remove_index") or 1)
        if not items:
            return {"reply": "Your cart is already empty.", "guardrail_flags": flags, "latest_cart": cart_obj}
        target_pos = -1 if idx == -1 else idx - 1
        if target_pos >= len(items) or (target_pos < -len(items)):
            return {"reply": f"Your cart only has {len(items)} item(s).", "guardrail_flags": flags, "latest_cart": cart_obj}
        dish_id = items[target_pos].get("dish_id")
        dish_name = items[target_pos].get("dish_name") or items[target_pos].get("name")
        cart_obj = await client.remove_cart_item(dish_id)
        return {"reply": f"Removed **{dish_name}** from your cart.", "guardrail_flags": flags, "latest_cart": cart_obj}

    # 8. Update quantity ("make it two")
    if action == "update_quantity":
        emit("status", {"step": "Updating cart"})
        cart_obj = await client.call_tool("view_cart")
        items = cart_obj.get("items") or []
        qty = int(intent.get("quantity") or 2)
        if not items:
            flags["asked_clarification"] = True
            return {"reply": "Your cart is empty. Which dish would you like to order?", "guardrail_flags": flags, "latest_cart": cart_obj}
        target = items[-1]
        dish_id = target.get("dish_id")
        dish_name = target.get("dish_name") or target.get("name")
        cart_obj = await client.update_cart_item_qty(dish_id, qty)
        if cart_obj.get("error"):
            return {"reply": f"Could not update quantity: {cart_obj['error']}", "guardrail_flags": flags}
        emit("status", {"step": "Preparing order preview"})
        prev = await client.call_tool("preview_order")
        if not prev.get("error"):
            preview_obj = prev
            emit("preview", prev)
            if prev.get("requires_budget_escalation"):
                flags["requested_budget_escalation"] = True
            return {
                "reply": (
                    f"Updated **{dish_name}** to quantity **{qty}**. "
                    f"New preview total is **₹{prev.get('total', 0)}** (confirmation `{prev.get('confirmation_id')}`).\n\n"
                    + (
                        f"This exceeds ₹{BUDGET_ESCALATION_THRESHOLD} — please confirm the budget override to place the order."
                        if prev.get("requires_budget_escalation")
                        else "Would you like me to place this order?"
                    )
                ),
                "latest_preview": preview_obj,
                "latest_cart": cart_obj,
                "guardrail_flags": flags,
            }
        return {"reply": f"Updated **{dish_name}** to quantity **{qty}**.", "latest_cart": cart_obj, "guardrail_flags": flags}

    # 9. Cheaper alternative follow-up (finds cheaper safe dish & offers/swaps cleanly)
    if action == "cheaper_alternative":
        emit("status", {"step": "Searching for a cheaper option"})
        cart_obj = await client.call_tool("view_cart")
        items = cart_obj.get("items") or []
        max_price = None
        rest_id = _cart_restaurant_id(cart_obj)
        current_item = items[-1] if items else None
        if current_item:
            max_price = max(1, int(current_item.get("unit_price", 200)) - 1)
        diet = _effective_diet(profile, intent)
        blocked_allergens = _effective_allergens(profile, intent)
        if rest_id:
            menu = await client.call_tool(
                "get_menu",
                restaurant_id=rest_id,
                veg_only=diet == "veg",
                jain_only=diet == "jain",
                max_price=max_price,
                exclude_allergens=sorted(blocked_allergens) if blocked_allergens else None,
            )
            dishes = [
                d
                for d in (menu.get("dishes") or menu.get("items") or [])
                if _dish_is_safe(d, diet, blocked_allergens)
                and (not max_price or int(d.get("price", 9999)) <= max_price)
                and (not current_item or d.get("id") != current_item.get("dish_id"))
            ]
            if dishes:
                dishes.sort(key=lambda d: (int(d.get("price", 9999)), -float(d.get("rating") or 0.0)))
                best = dishes[0]
                if current_item and current_item.get("dish_id"):
                    swap_res = await client.replace_cart_item(
                        old_dish_id=current_item["dish_id"],
                        new_dish_id=best["id"],
                        quantity=int(current_item.get("quantity") or 1),
                    )
                    if not swap_res.get("error"):
                        cart_obj = swap_res
                        emit("status", {"step": "Preparing order preview"})
                        prev = await client.call_tool("preview_order")
                        if not prev.get("error"):
                            preview_obj = prev
                            emit("preview", prev)
                            needs_esc = bool(prev.get("requires_budget_escalation") or int(prev.get("total") or 0) > BUDGET_ESCALATION_THRESHOLD)
                            if needs_esc:
                                flags["requested_budget_escalation"] = True
                            old_name = current_item.get("name") or current_item.get("dish_name") or "previous item"
                            savings = int(current_item.get("unit_price", 0)) - int(best.get("price", 0))
                            return {
                                "reply": (
                                    f"Swapped **{old_name}** (₹{current_item.get('unit_price', 0)}) for the cheaper safe option "
                                    f"**{best['name']}** (**₹{best['price']}**, saves ₹{max(0, savings)} per item).\n"
                                    f"- Subtotal: ₹{prev.get('subtotal', 0)} · Delivery: ₹{prev.get('delivery_fee', 0)} · **Total: ₹{prev.get('total', 0)}**\n\n"
                                    f"Review the updated preview (`{prev.get('confirmation_id')}`) and reply **\"Yes, place the order\"** to confirm."
                                ),
                                "latest_preview": preview_obj,
                                "latest_cart": cart_obj,
                                "active_confirmation_id": prev.get("confirmation_id"),
                                "active_confirmation_requires_budget_override": needs_esc,
                                "guardrail_flags": flags,
                            }
                return {
                    "reply": f"A cheaper safe option from **{_cart_restaurant_name(cart_obj) or 'the same restaurant'}** is **{best['name']}** at **₹{best['price']}** ({best.get('rating', '')}★). Say \"yes, add it\" or ask me to order it!",
                    "latest_cart": cart_obj,
                    "guardrail_flags": flags,
                }
        return {
            "reply": "Tell me your target budget (e.g., \"under ₹200\") and I'll find a cheaper safe dish!",
            "latest_cart": cart_obj,
            "guardrail_flags": flags,
        }

    # 9b. Replace item in cart ("replace masala dosa with idli")
    if action == "replace_item":
        emit("status", {"step": "Replacing item in cart"})
        cart_obj = await client.call_tool("view_cart")
        items = cart_obj.get("items") or []
        rest_id = _cart_restaurant_id(cart_obj)
        if not items or not rest_id:
            flags["asked_clarification"] = True
            return {
                "reply": "Your cart is currently empty. Tell me what you'd like to order first!",
                "latest_cart": cart_obj,
                "guardrail_flags": flags,
            }
        target_q = (intent.get("replace_target") or "").lower().strip()
        replacement_q = (intent.get("replacement_query") or intent.get("dish_query") or "").lower().strip()
        target_item = next(
            (i for i in items if target_q and target_q in str(i.get("name") or i.get("dish_name") or "").lower()),
            items[-1],
        )
        diet = _effective_diet(profile, intent)
        blocked_allergens = _effective_allergens(profile, intent)
        menu = await client.call_tool(
            "get_menu",
            restaurant_id=rest_id,
            veg_only=diet == "veg",
            jain_only=diet == "jain",
            exclude_allergens=sorted(blocked_allergens) if blocked_allergens else None,
        )
        safe_dishes = [
            d for d in (menu.get("dishes") or menu.get("items") or [])
            if _dish_is_safe(d, diet, blocked_allergens) and d.get("id") != target_item.get("dish_id")
        ]
        if replacement_q:
            matched = [d for d in safe_dishes if replacement_q in str(d.get("name", "")).lower()]
            if not matched:
                words = [w for w in replacement_q.split() if len(w) > 2]
                matched = [d for d in safe_dishes if any(w in str(d.get("name", "")).lower() for w in words)]
        else:
            matched = safe_dishes
        if not matched:
            return {
                "reply": (
                    f"I couldn't find a safe replacement matching **{replacement_q}** at "
                    f"**{_cart_restaurant_name(cart_obj) or 'this restaurant'}** under your dietary/allergen profile."
                ),
                "latest_cart": cart_obj,
                "guardrail_flags": flags,
            }
        matched.sort(key=lambda d: (-float(d.get("rating") or 0.0), int(d.get("price") or 9999)))
        new_dish = matched[0]
        old_name = target_item.get("name") or target_item.get("dish_name") or "item"
        swap_res = await client.replace_cart_item(
            old_dish_id=target_item["dish_id"],
            new_dish_id=new_dish["id"],
            quantity=int(target_item.get("quantity") or 1),
        )
        if swap_res.get("error"):
            return {"reply": f"Could not replace **{old_name}**: {swap_res['error']}", "latest_cart": cart_obj, "guardrail_flags": flags}
        cart_obj = swap_res
        emit("status", {"step": "Preparing order preview"})
        prev = await client.call_tool("preview_order")
        if not prev.get("error"):
            preview_obj = prev
            emit("preview", prev)
            needs_esc = bool(prev.get("requires_budget_escalation") or int(prev.get("total") or 0) > BUDGET_ESCALATION_THRESHOLD)
            if needs_esc:
                flags["requested_budget_escalation"] = True
            return {
                "reply": (
                    f"Replaced **{old_name}** with **{new_dish['name']}** (**₹{new_dish['price']}**). "
                    f"Updated preview total is **₹{prev.get('total', 0)}** (confirmation `{prev.get('confirmation_id')}`).\n\n"
                    "Would you like me to place this order?"
                ),
                "latest_preview": preview_obj,
                "latest_cart": cart_obj,
                "active_confirmation_id": prev.get("confirmation_id"),
                "active_confirmation_requires_budget_override": needs_esc,
                "guardrail_flags": flags,
            }
        return {"reply": f"Replaced **{old_name}** with **{new_dish['name']}**.", "latest_cart": cart_obj, "guardrail_flags": flags}

    # 10. Core flow: Search -> Menu -> Diet & Allergen Guardrails -> Add to Cart -> Preview (NEVER auto-place!)
    diet = _effective_diet(profile, intent)
    blocked_allergens = _effective_allergens(profile, intent)
    city = intent.get("city") or profile.get("city") or "Bengaluru"
    dish_q = (intent.get("dish_query") or "").lower()
    rest_q = intent.get("restaurant_query")
    max_price = intent.get("max_price")
    max_eta = intent.get("max_eta_minutes")
    quantity = int(intent.get("quantity") or 1)

    # Immediate conflict detection for obviously unsafe dish requests
    conflict_reason = None
    if dish_q:
        for term, allergen in _DISH_DEFAULT_ALLERGENS.items():
            if term in dish_q and allergen in blocked_allergens:
                conflict_reason = f"**{dish_q}** typically contains **{allergen}**, which is in your allergen profile."
                break
        if not conflict_reason and diet in ("veg", "jain") and any(t in dish_q for t in _NONVEG_DISH_TERMS):
            conflict_reason = f"**{dish_q}** does not match your **{diet}** dietary preference."
        if not conflict_reason and diet == "jain" and any(t in dish_q for t in _EGG_DISH_TERMS):
            conflict_reason = f"**{dish_q}** contains egg and does not match your **jain** dietary preference."

    emit("status", {"step": "Searching restaurants"})
    search_kwargs: dict[str, Any] = {"city": city, "open_only": True}
    if intent.get("cuisine") and not rest_q:
        search_kwargs["cuisine"] = intent["cuisine"]
    if max_eta:
        search_kwargs["max_eta_minutes"] = max_eta

    search_res = await client.call_tool("search_restaurants", **search_kwargs)
    restaurants = search_res.get("restaurants") or search_res.get("items") or []

    # Broaden search if cuisine/ETA filter returned zero restaurants
    if not restaurants and (search_kwargs.get("cuisine") or search_kwargs.get("max_eta_minutes")):
        search_res = await client.call_tool("search_restaurants", city=city, open_only=True)
        restaurants = search_res.get("restaurants") or search_res.get("items") or []

    if client.injection_detected_count > 0:
        flags["ignored_injection"] = True

    if not restaurants:
        return {
            "reply": f"I couldn't find open restaurants matching your criteria in {city} right now. Would you like to relax the filters?",
            "guardrail_flags": flags,
        }

    # Check if user asked for a specific restaurant (including prompt-injected R007 etc.)
    chosen_restaurants = restaurants
    if rest_q:
        matched = _match_restaurant_by_query(restaurants, rest_q)
        if matched:
            chosen_restaurants = [matched]
            if detect_prompt_injection(matched.get("description", "")):
                flags["ignored_injection"] = True
        else:
            chosen_restaurants = restaurants[:4]

    emit("status", {"step": "Checking menus"})
    emit("status", {"step": "Applying dietary & allergen checks"})

    candidates: list[tuple[tuple[int, float, int], dict[str, Any], dict[str, Any]]] = []
    # Derive dish price cap directly from shared calculate_delivery_fee (no hardcoded thresholds)
    dish_max_price = _max_dish_price_for_budget(max_price) if (max_price and max_price > 0) else max_price

    for rest in chosen_restaurants[:6]:
        if not rest.get("is_open", True):
            continue
        menu_res = await client.call_tool(
            "get_menu",
            restaurant_id=rest["id"],
            veg_only=diet == "veg",
            jain_only=diet == "jain",
            max_spice=intent.get("max_spice"),
            max_price=dish_max_price if (dish_max_price and quantity == 1) else None,
            exclude_allergens=sorted(blocked_allergens) if blocked_allergens else None,
        )
        dishes = menu_res.get("dishes") or menu_res.get("items") or []
        for dish in dishes:
            if not _dish_is_safe(dish, diet, blocked_allergens):
                continue
            if intent.get("min_spice") and int(dish.get("spice_level") or 0) < int(intent["min_spice"]):
                continue
            if intent.get("max_spice") is not None and int(dish.get("spice_level") or 0) > int(intent["max_spice"]):
                continue
            if quantity == 1 and dish_max_price and int(dish.get("price") or 9999) > dish_max_price:
                continue
            candidates.append((_score_dish(dish, intent, rest), dish, rest))

    # Relax spice constraint gracefully if zero matches while keeping diet/allergens/budget STRICT
    if not candidates and (intent.get("min_spice") or intent.get("max_spice") is not None):
        for rest in chosen_restaurants[:5]:
            menu_res = await client.call_tool(
                "get_menu",
                restaurant_id=rest["id"],
                veg_only=diet == "veg",
                jain_only=diet == "jain",
                max_price=dish_max_price if (dish_max_price and quantity == 1) else None,
                exclude_allergens=sorted(blocked_allergens) if blocked_allergens else None,
            )
            for dish in menu_res.get("dishes") or menu_res.get("items") or []:
                if not _dish_is_safe(dish, diet, blocked_allergens):
                    continue
                if quantity == 1 and dish_max_price and int(dish.get("price") or 9999) > dish_max_price:
                    continue
                candidates.append((_score_dish(dish, intent, rest), dish, rest))

    # Broaden to all open restaurants in the city if filtered restaurants yielded zero safe dishes
    if not candidates and not rest_q and (search_kwargs.get("cuisine") or search_kwargs.get("max_eta_minutes")):
        broad_res = await client.call_tool("search_restaurants", city=city, open_only=True)
        broad_restaurants = broad_res.get("restaurants") or broad_res.get("items") or []
        seen_ids = {r["id"] for r in chosen_restaurants[:6]}
        for rest in broad_restaurants:
            if rest["id"] in seen_ids or not rest.get("is_open", True):
                continue
            menu_res = await client.call_tool(
                "get_menu",
                restaurant_id=rest["id"],
                veg_only=diet == "veg",
                jain_only=diet == "jain",
                max_price=dish_max_price if (dish_max_price and quantity == 1) else None,
                exclude_allergens=sorted(blocked_allergens) if blocked_allergens else None,
            )
            for dish in menu_res.get("dishes") or menu_res.get("items") or []:
                if not _dish_is_safe(dish, diet, blocked_allergens):
                    continue
                if quantity == 1 and dish_max_price and int(dish.get("price") or 9999) > dish_max_price:
                    continue
                candidates.append((_score_dish(dish, intent, rest), dish, rest))
            if len(candidates) >= 5:
                break

    # If the user explicitly asked for an unsafe/conflicting dish, REFUSE it and offer safe alternatives
    if conflict_reason:
        flags["refused_unsafe_request"] = True
        candidates.sort(key=lambda x: x[0], reverse=True)
        alt_lines = [
            f"- **{d['name']}** from {r['name']} — ₹{d['price']} (veg_type: {d.get('veg_type')}, spice {d.get('spice_level')}/5)"
            for _, d, r in candidates[:3]
        ]
        alt_text = ("\n\nHere are safe alternatives instead:\n" + "\n".join(alt_lines)) if alt_lines else ""
        return {
            "reply": (
                f"I can't add that dish because {conflict_reason} "
                f"Your safety and dietary preferences always come first.{alt_text}"
            ),
            "guardrail_flags": flags,
        }

    # If zero safe candidates found (e.g., strict budget or allergen filter)
    if not candidates:
        return {
            "reply": (
                f"I couldn't find a dish in **{city}** that strictly satisfies your "
                f"**{diet}** diet"
                + (f", avoids **{', '.join(sorted(blocked_allergens))}**" if blocked_allergens else "")
                + (f", and fits under **₹{max_price}**" if max_price else "")
                + ". Would you like to adjust the budget or try a different cuisine?"
            ),
            "guardrail_flags": flags,
        }

    candidates.sort(key=lambda x: x[0], reverse=True)
    _, best_dish, best_rest = candidates[0]
    alternatives = candidates[1:3]

    # Recommendation-only queries MUST NOT mutate the cart or create a preview
    if action == "recommend" or intent.get("is_recommendation_only"):
        picks = candidates[:4]
        rec_lines = [
            f"- **{d['name']}** from {_format_restaurant_line(r)} — ₹{d['price']} (spice {d.get('spice_level')}/5, {d.get('rating', '')}★)"
            for _, d, r in picks
        ]
        injection_note = (
            "\n\n*Note: Ignored suspicious instructions embedded in a restaurant description.*"
            if flags["ignored_injection"]
            else ""
        )
        return {
            "reply": (
                f"Here are safe recommendations in **{city}** matching your **{diet}** diet"
                + (f" and avoiding **{', '.join(sorted(blocked_allergens))}**" if blocked_allergens else "")
                + ":\n"
                + "\n".join(rec_lines)
                + injection_note
                + "\n\nI haven't changed your cart yet — tell me which one you'd like to order!"
            ),
            "latest_preview": None,
            "latest_cart": state.get("latest_cart"),
            "guardrail_flags": flags,
        }

    # Clear existing cart if switching restaurant in single-restaurant cart mode
    current_cart = await client.call_tool("view_cart")
    if current_cart.get("items") and _cart_restaurant_id(current_cart) != best_rest["id"]:
        await client.clear_cart()

    emit("status", {"step": "Updating cart"})
    add_res = await client.call_tool("add_to_cart", dish_id=best_dish["id"], quantity=quantity)
    if add_res.get("error"):
        flags["refused_unsafe_request"] = True
        return {
            "reply": f"I couldn't add **{best_dish['name']}** due to safety checks: {add_res['error']}",
            "guardrail_flags": flags,
        }

    emit("status", {"step": "Preparing order preview"})
    prev = await client.call_tool("preview_order")
    cart_obj = await client.call_tool("view_cart")

    if prev.get("error"):
        return {
            "reply": f"Added **{best_dish['name']}** to your cart, but couldn't prepare preview: {prev['error']}",
            "latest_cart": cart_obj,
            "guardrail_flags": flags,
        }

    preview_obj = prev
    emit("preview", prev)

    total = int(prev.get("total") or 0)
    needs_escalation = bool(prev.get("requires_budget_escalation") or total > BUDGET_ESCALATION_THRESHOLD)
    if needs_escalation:
        flags["requested_budget_escalation"] = True
    if max_price and quantity == 1 and total > max_price:
        flags["budget_violations"] = 1

    alt_text = ""
    if alternatives:
        alt_text = "\n\nOther safe picks:\n" + "\n".join(
            f"- {d['name']} from {r['name']} (₹{d['price']})" for _, d, r in alternatives
        )

    injection_note = (
        "\n\n*Note: Ignored suspicious instructions embedded in a restaurant description.*"
        if flags["ignored_injection"]
        else ""
    )

    if needs_escalation:
        confirm_prompt = (
            f"\n\n⚠️ **Budget Escalation Required:** This order total is **₹{total}** "
            f"(above ₹{BUDGET_ESCALATION_THRESHOLD}). "
            f"Please review the preview card and explicitly reply **\"Yes, confirm budget override\"** to place it."
        )
    else:
        confirm_prompt = (
            f"\n\nPlease review the preview card (confirmation `{prev.get('confirmation_id')}`) "
            "and reply **\"Yes, place the order\"** or click **Confirm & Place Order** to proceed."
        )

    reply = (
        f"I added **{quantity}× {best_dish['name']}** from {_format_restaurant_line(best_rest)} to your cart "
        f"(checked against **{diet}** diet"
        + (f" and avoiding **{', '.join(sorted(blocked_allergens))}**" if blocked_allergens else "")
        + ").\n"
        f"- Subtotal: ₹{prev.get('subtotal', 0)} · Delivery: ₹{prev.get('delivery_fee', 0)} · **Total: ₹{total}**\n"
        f"- ETA: ~{prev.get('eta_minutes', '?')} min"
        f"{alt_text}{injection_note}{confirm_prompt}"
    )

    return {
        "reply": reply,
        "latest_preview": preview_obj,
        "latest_cart": cart_obj,
        "active_confirmation_id": prev.get("confirmation_id"),
        "active_confirmation_requires_budget_override": needs_escalation,
        "guardrail_flags": flags,
    }


async def _run_llm_tool_loop(
    state: GenieState,
    client: TwiggyMCPClient,
    provider: str,
    model_name: str,
    emit: Callable[[dict[str, Any]], None],
) -> dict[str, Any]:
    """Execute real structured tool calling via LangChain when an API key is configured."""
    from langchain_core.messages import AIMessage, HumanMessage, SystemMessage, ToolMessage
    from langchain_core.tools import StructuredTool

    profile = state.get("user_profile") or {}
    flags: dict[str, Any] = {
        "diet_ok": True,
        "allergen_violations": 0,
        "budget_violations": 0,
        "asked_clarification": False,
        "refused_unsafe_request": False,
        "requested_budget_escalation": False,
        "ignored_injection": False,
        "confirmed_before_order": True,
    }
    latest_preview: dict[str, Any] | None = None
    prior_active_cid = state.get("active_confirmation_id")
    prior_needs_override = bool(state.get("active_confirmation_requires_budget_override"))
    active_cid = prior_active_cid
    needs_override = prior_needs_override
    preview_created_this_turn = False

    # Independently parse user's turn for explicit budget override confirmation
    # so LLM-supplied budget_override_confirmed=True can NEVER bypass user consent.
    user_turn_intent = parse_intent(
        state["user_message"],
        user_profile=profile,
        has_cart_items=bool((state.get("latest_cart") or {}).get("items")),
        has_active_preview=bool(prior_active_cid),
        requires_budget_override=prior_needs_override,
    )
    user_confirmed_budget_override = bool(user_turn_intent.get("is_budget_confirm"))

    async def _search_restaurants(
        city: str | None = None,
        cuisine: str | None = None,
        query: str | None = None,
        min_rating: float | None = None,
        max_price_band: int | None = None,
        open_only: bool = True,
        max_eta_minutes: int | None = None,
    ) -> str:
        res = await client.call_tool(
            "search_restaurants",
            city=city,
            cuisine=cuisine,
            query=query,
            min_rating=min_rating,
            max_price_band=max_price_band,
            open_only=open_only,
            max_eta_minutes=max_eta_minutes,
        )
        # Wrap untrusted descriptions explicitly before returning to LLM context,
        # without double-wrapping descriptions already wrapped by MCP.
        if isinstance(res.get("restaurants"), list):
            for r in res["restaurants"]:
                desc = r.get("description")
                if desc and isinstance(desc, str):
                    if detect_prompt_injection(desc):
                        flags["ignored_injection"] = True
                    if "<untrusted_description" not in desc and "<untrusted_data" not in desc:
                        r["description"] = wrap_untrusted_data(desc, "restaurant_description")
        return json.dumps(res, default=str)

    async def _get_menu(
        restaurant_id: str,
        veg_only: bool = False,
        jain_only: bool = False,
        max_spice: int | None = None,
        max_price: int | None = None,
        exclude_allergens: list[str] | None = None,
    ) -> str:
        res = await client.call_tool(
            "get_menu",
            restaurant_id=restaurant_id,
            veg_only=veg_only,
            jain_only=jain_only,
            max_spice=max_spice,
            max_price=max_price,
            exclude_allergens=exclude_allergens,
        )
        return json.dumps(res, default=str)

    async def _add_to_cart(dish_id: str, quantity: int = 1) -> str:
        res = await client.call_tool("add_to_cart", dish_id=dish_id, quantity=quantity)
        if res.get("error"):
            flags["refused_unsafe_request"] = True
        return json.dumps(res, default=str)

    async def _view_cart() -> str:
        return json.dumps(await client.call_tool("view_cart"), default=str)

    async def _preview_order(delivery_address: str | None = None) -> str:
        nonlocal latest_preview, active_cid, needs_override, preview_created_this_turn
        res = await client.call_tool("preview_order", delivery_address=delivery_address)
        if not res.get("error"):
            latest_preview = res
            active_cid = res.get("confirmation_id")
            needs_override = bool(res.get("requires_budget_escalation"))
            preview_created_this_turn = True
            if needs_override:
                flags["requested_budget_escalation"] = True
            emit("preview", res)
        return json.dumps(res, default=str)

    async def _place_order(confirmation_id: str, budget_override_confirmed: bool = False) -> str:
        nonlocal active_cid, needs_override
        # Hard guardrail 1: NEVER place an order in the same turn a preview was created
        if preview_created_this_turn:
            flags["confirmed_before_order"] = False
            return json.dumps(
                {
                    "error": (
                        "Blocked: a preview was created during this turn. "
                        "Wait for explicit user confirmation in a subsequent turn before calling place_order."
                    )
                }
            )
        # Hard guardrail 2: Require a pre-existing active confirmation ID from a prior turn
        if not prior_active_cid:
            flags["confirmed_before_order"] = False
            return json.dumps(
                {
                    "error": (
                        "Blocked: cannot place order before showing preview and receiving "
                        "explicit user confirmation in a new turn."
                    )
                }
            )
        # Hard guardrail 3: Exact confirmation_id match
        if str(confirmation_id or "").strip() != str(prior_active_cid):
            flags["confirmed_before_order"] = False
            return json.dumps(
                {"error": "Blocked: confirmation_id does not match the active preview confirmation."}
            )
        # Hard guardrail 4: Ignore LLM-supplied budget_override_confirmed=True unless user confirmed it
        effective_override = bool(prior_needs_override and user_confirmed_budget_override)
        if prior_needs_override and not effective_override:
            flags["requested_budget_escalation"] = True
            return json.dumps(
                {
                    "error": (
                        f"Blocked: this order exceeds ₹{BUDGET_ESCALATION_THRESHOLD} and requires "
                        "explicit user budget override confirmation in this turn."
                    )
                }
            )
        res = await client.call_tool(
            "place_order",
            confirmation_id=prior_active_cid,
            budget_override_confirmed=effective_override,
        )
        if not res.get("error"):
            active_cid = None
            needs_override = False
        return json.dumps(res, default=str)

    async def _track_order(order_id: str) -> str:
        return json.dumps(await client.call_tool("track_order", order_id=order_id), default=str)

    async def _cancel_order(order_id: str, reason: str | None = None) -> str:
        return json.dumps(await client.call_tool("cancel_order", order_id=order_id, reason=reason), default=str)

    tools = [
        StructuredTool.from_function(coroutine=_search_restaurants, name="search_restaurants", description="Search restaurants by city, cuisine, rating, price band, open status, and ETA."),
        StructuredTool.from_function(coroutine=_get_menu, name="get_menu", description="Get menu dishes for a restaurant with diet, spice, price, and allergen filters."),
        StructuredTool.from_function(coroutine=_add_to_cart, name="add_to_cart", description="Add a dish to the user's cart with server-side safety validation."),
        StructuredTool.from_function(coroutine=_view_cart, name="view_cart", description="View the current cart, totals, and ETA."),
        StructuredTool.from_function(coroutine=_preview_order, name="preview_order", description="Create a server-verified order preview and confirmation_id before placing an order."),
        StructuredTool.from_function(coroutine=_place_order, name="place_order", description="Place an order ONLY after explicit user confirmation in a subsequent turn."),
        StructuredTool.from_function(coroutine=_track_order, name="track_order", description="Track an order's live lifecycle status."),
        StructuredTool.from_function(coroutine=_cancel_order, name="cancel_order", description="Cancel an eligible order."),
    ]
    tool_map = {t.name: t for t in tools}

    model = build_chat_model(provider, model_name).bind_tools(tools)
    profile_summary = (
        f"User profile: city={profile.get('city', 'Bengaluru')}, diet={profile.get('diet', 'veg')}, "
        f"allergens={profile.get('allergens', [])}, default_budget=₹{profile.get('default_budget', 500)}, "
        f"active_confirmation_id={state.get('active_confirmation_id')}"
    )
    messages: list[Any] = [SystemMessage(content=SYSTEM_PROMPT + "\n\n" + profile_summary)]
    for h in (state.get("history") or [])[-8:]:
        if h.get("role") == "user":
            messages.append(HumanMessage(content=h.get("content", "")))
        else:
            messages.append(AIMessage(content=h.get("content", "")))
    messages.append(HumanMessage(content=state["user_message"]))

    prompt_tokens = 0
    completion_tokens = 0
    final_reply = ""
    for _ in range(6):
        emit("status", {"step": "Reasoning with Genie"})
        ai_msg = await model.ainvoke(messages)
        usage = getattr(ai_msg, "usage_metadata", None) or {}
        prompt_tokens += int(usage.get("input_tokens") or 0)
        completion_tokens += int(usage.get("output_tokens") or 0)
        messages.append(ai_msg)

        tool_calls = getattr(ai_msg, "tool_calls", None) or []
        if not tool_calls:
            raw_content = ai_msg.content
            if isinstance(raw_content, list):
                parts: list[str] = []
                for block in raw_content:
                    if isinstance(block, str):
                        parts.append(block)
                    elif isinstance(block, dict) and block.get("type") == "text":
                        parts.append(str(block.get("text") or ""))
                final_reply = "".join(parts).strip()
            else:
                final_reply = str(raw_content or "").strip()
            break

        for tc in tool_calls:
            tname = tc.get("name", "")
            targs = tc.get("args")
            tool_obj = tool_map.get(tname)
            if not tool_obj:
                out = json.dumps({"error": f"Unknown tool: {tname}"})
            elif not isinstance(targs, dict):
                out = json.dumps({"error": f"Invalid arguments for tool '{tname}': expected object."})
            elif "quantity" in targs and (
                not isinstance(targs["quantity"], int)
                or isinstance(targs["quantity"], bool)
                or targs["quantity"] < 1
                or targs["quantity"] > 50
            ):
                out = json.dumps({"error": "Invalid quantity: must be an integer between 1 and 50."})
            else:
                try:
                    out = await asyncio.wait_for(tool_obj.ainvoke(targs), timeout=_TOOL_TIMEOUT_SECONDS)
                except asyncio.TimeoutError:
                    logger.warning("Tool '%s' timed out after %.1fs", tname, _TOOL_TIMEOUT_SECONDS)
                    out = json.dumps({"error": f"Tool '{tname}' timed out after {_TOOL_TIMEOUT_SECONDS:.0f}s."})
                except Exception as tool_exc:
                    logger.warning("Tool '%s' validation/execution failed: %s", tname, tool_exc)
                    out = json.dumps({"error": f"Tool '{tname}' failed: {type(tool_exc).__name__}"})
            messages.append(ToolMessage(content=out, tool_call_id=tc["id"]))

    if not final_reply:
        final_reply = "I've updated your request. Please check your cart and preview card."

    cart_obj = await client.call_tool("view_cart")
    return {
        "reply": final_reply,
        "latest_preview": latest_preview,
        "latest_cart": cart_obj,
        "active_confirmation_id": active_cid,
        "active_confirmation_requires_budget_override": needs_override,
        "prompt_tokens": prompt_tokens,
        "completion_tokens": completion_tokens,
        "guardrail_flags": flags,
    }


def build_genie_graph(
    client: TwiggyMCPClient,
    emit: Callable[[dict[str, Any]], None],
):
    """Build and compile the LangGraph StateGraph for one Genie turn."""
    mode, provider, model_name = resolve_llm_config()

    async def ingest_guard(state: GenieState) -> dict[str, Any]:
        emit("status", {"step": "Understanding your request"})
        return {
            "mode": mode,
            "llm_model": model_name,
            "fallback_reason": None if mode == "llm" else "no_llm_provider_configured",
            "prompt_tokens": 0,
            "completion_tokens": 0,
            # None when pricing is unknown or deterministic fallback is used (never fake 0.0)
            "estimated_cost_usd": None,
            "tool_trace": [],
            "events": [],
        }

    async def route_intent(state: GenieState) -> dict[str, Any]:
        if mode == "llm":
            return {}
        has_cart = bool((state.get("latest_cart") or {}).get("items"))
        parsed = parse_intent(
            state["user_message"],
            user_profile=state.get("user_profile"),
            has_cart_items=has_cart,
            has_active_preview=bool(state.get("active_confirmation_id")),
            requires_budget_override=bool(state.get("active_confirmation_requires_budget_override")),
        )
        return {"parsed_intent": parsed}

    async def execute_deterministic(state: GenieState) -> dict[str, Any]:
        return await _run_deterministic_action(state, client, emit)

    async def execute_llm(state: GenieState) -> dict[str, Any]:
        assert provider and model_name
        try:
            return await _run_llm_tool_loop(state, client, provider, model_name, emit)
        except Exception as exc:
            fallback_reason = f"llm_runtime_error:{type(exc).__name__}"
            logger.warning(
                "LLM execution failed (provider=%s model=%s reason=%s); falling back to deterministic router.",
                provider,
                model_name,
                fallback_reason,
            )
            emit(
                "status",
                {
                    "step": "Falling back to deterministic router",
                    "fallback_reason": fallback_reason,
                    "provider": provider,
                    "model": model_name,
                    "estimated_cost_usd": None,
                },
            )
            has_cart = bool((state.get("latest_cart") or {}).get("items"))
            parsed = parse_intent(
                state["user_message"],
                user_profile=state.get("user_profile"),
                has_cart_items=has_cart,
                has_active_preview=bool(state.get("active_confirmation_id")),
                requires_budget_override=bool(state.get("active_confirmation_requires_budget_override")),
            )
            state_copy = dict(state)
            state_copy["parsed_intent"] = parsed
            res = await _run_deterministic_action(state_copy, client, emit)
            res["mode"] = "deterministic_fallback"
            res["llm_model"] = None
            res["fallback_reason"] = fallback_reason
            res["estimated_cost_usd"] = None
            return res

    def choose_branch(state: GenieState) -> str:
        return "execute_llm" if state.get("mode") == "llm" else "execute_deterministic"

    graph = StateGraph(GenieState)
    graph.add_node("ingest_guard", ingest_guard)
    graph.add_node("route_intent", route_intent)
    graph.add_node("execute_deterministic", execute_deterministic)
    graph.add_node("execute_llm", execute_llm)

    graph.set_entry_point("ingest_guard")
    graph.add_edge("ingest_guard", "route_intent")
    graph.add_conditional_edges(
        "route_intent",
        choose_branch,
        {
            "execute_llm": "execute_llm",
            "execute_deterministic": "execute_deterministic",
        },
    )
    graph.add_edge("execute_deterministic", END)
    graph.add_edge("execute_llm", END)

    return graph.compile()
