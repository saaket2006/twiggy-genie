"""Add domain check constraints and composite indexes.

Revision ID: 0002_constraints_and_indexes
Revises: 0001_initial_schema
Create Date: 2026-12-25
"""

from __future__ import annotations

from collections.abc import Sequence

from alembic import op

revision: str = "0002_constraints_and_indexes"
down_revision: str | Sequence[str] | None = "0001_initial_schema"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.batch_alter_table("users") as batch_op:
        batch_op.create_check_constraint(
            "ck_users_default_budget_non_negative",
            "default_budget >= 0",
        )
        batch_op.create_check_constraint(
            "ck_users_diet_valid",
            "diet IN ('veg', 'jain', 'eggetarian', 'nonveg')",
        )

    with op.batch_alter_table("restaurants") as batch_op:
        batch_op.create_check_constraint(
            "ck_restaurants_price_band_range",
            "price_band >= 1 AND price_band <= 4",
        )

    with op.batch_alter_table("dishes") as batch_op:
        batch_op.create_check_constraint(
            "ck_dishes_spice_level_range",
            "spice_level >= 0 AND spice_level <= 5",
        )
        batch_op.create_check_constraint(
            "ck_dishes_price_non_negative",
            "price >= 0",
        )
        batch_op.create_check_constraint(
            "ck_dishes_prep_minutes_non_negative",
            "prep_minutes >= 0",
        )
        batch_op.create_check_constraint(
            "ck_dishes_veg_type_valid",
            "veg_type IN ('veg', 'egg', 'nonveg')",
        )

    with op.batch_alter_table("cart_items") as batch_op:
        batch_op.drop_constraint("ck_cart_items_quantity_positive", type_="check")
        batch_op.create_check_constraint(
            "ck_cart_items_quantity_range",
            "quantity >= 1 AND quantity <= 50",
        )

    with op.batch_alter_table("order_confirmations") as batch_op:
        batch_op.create_check_constraint(
            "ck_order_confirmations_subtotal_non_negative",
            "subtotal >= 0",
        )
        batch_op.create_check_constraint(
            "ck_order_confirmations_delivery_fee_non_negative",
            "delivery_fee >= 0",
        )
        batch_op.create_check_constraint(
            "ck_order_confirmations_total_non_negative",
            "total >= 0",
        )

    op.create_index(
        "ix_order_confirmations_user_consumed_invalidated",
        "order_confirmations",
        ["user_id", "consumed_at", "invalidated_at"],
        unique=False,
    )
    op.create_index(
        "ix_order_confirmations_expires_at",
        "order_confirmations",
        ["expires_at"],
        unique=False,
    )

    with op.batch_alter_table("orders") as batch_op:
        batch_op.create_check_constraint(
            "ck_orders_subtotal_non_negative",
            "subtotal >= 0",
        )
        batch_op.create_check_constraint(
            "ck_orders_delivery_fee_non_negative",
            "delivery_fee >= 0",
        )
        batch_op.create_check_constraint(
            "ck_orders_total_non_negative",
            "total >= 0",
        )
        batch_op.create_check_constraint(
            "ck_orders_eta_minutes_non_negative",
            "eta_minutes >= 0",
        )
        batch_op.create_check_constraint(
            "ck_orders_status_valid",
            "status IN ('PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED')",
        )

    op.create_index(
        "ix_orders_user_created_at",
        "orders",
        ["user_id", "created_at"],
        unique=False,
    )

    with op.batch_alter_table("order_items") as batch_op:
        batch_op.create_check_constraint(
            "ck_order_items_quantity_positive",
            "quantity >= 1",
        )
        batch_op.create_check_constraint(
            "ck_order_items_unit_price_non_negative",
            "unit_price >= 0",
        )
        batch_op.create_check_constraint(
            "ck_order_items_line_total_non_negative",
            "line_total >= 0",
        )


def downgrade() -> None:
    with op.batch_alter_table("order_items") as batch_op:
        batch_op.drop_constraint("ck_order_items_line_total_non_negative", type_="check")
        batch_op.drop_constraint("ck_order_items_unit_price_non_negative", type_="check")
        batch_op.drop_constraint("ck_order_items_quantity_positive", type_="check")

    op.drop_index("ix_orders_user_created_at", table_name="orders")
    with op.batch_alter_table("orders") as batch_op:
        batch_op.drop_constraint("ck_orders_status_valid", type_="check")
        batch_op.drop_constraint("ck_orders_eta_minutes_non_negative", type_="check")
        batch_op.drop_constraint("ck_orders_total_non_negative", type_="check")
        batch_op.drop_constraint("ck_orders_delivery_fee_non_negative", type_="check")
        batch_op.drop_constraint("ck_orders_subtotal_non_negative", type_="check")

    op.drop_index("ix_order_confirmations_expires_at", table_name="order_confirmations")
    op.drop_index(
        "ix_order_confirmations_user_consumed_invalidated",
        table_name="order_confirmations",
    )
    with op.batch_alter_table("order_confirmations") as batch_op:
        batch_op.drop_constraint(
            "ck_order_confirmations_total_non_negative", type_="check"
        )
        batch_op.drop_constraint(
            "ck_order_confirmations_delivery_fee_non_negative", type_="check"
        )
        batch_op.drop_constraint(
            "ck_order_confirmations_subtotal_non_negative", type_="check"
        )

    with op.batch_alter_table("cart_items") as batch_op:
        batch_op.drop_constraint("ck_cart_items_quantity_range", type_="check")
        batch_op.create_check_constraint(
            "ck_cart_items_quantity_positive",
            "quantity >= 1",
        )

    with op.batch_alter_table("dishes") as batch_op:
        batch_op.drop_constraint("ck_dishes_veg_type_valid", type_="check")
        batch_op.drop_constraint("ck_dishes_prep_minutes_non_negative", type_="check")
        batch_op.drop_constraint("ck_dishes_price_non_negative", type_="check")
        batch_op.drop_constraint("ck_dishes_spice_level_range", type_="check")

    with op.batch_alter_table("restaurants") as batch_op:
        batch_op.drop_constraint("ck_restaurants_price_band_range", type_="check")

    with op.batch_alter_table("users") as batch_op:
        batch_op.drop_constraint("ck_users_diet_valid", type_="check")
        batch_op.drop_constraint("ck_users_default_budget_non_negative", type_="check")
