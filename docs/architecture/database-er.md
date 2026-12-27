# Database Entity-Relationship Diagram

Complete schema for all 10 tables defined in [`backend/migrations/versions/0001_initial_schema.py`](../../backend/migrations/versions/0001_initial_schema.py) and [`backend/app/models/`](../../backend/app/models).

```mermaid
erDiagram
    users ||--o| carts : "owns (1:1)"
    users ||--o{ order_confirmations : "requests"
    users ||--o{ orders : "places"
    users ||--o{ conversations : "has"

    restaurants ||--o{ dishes : "serves"
    restaurants ||--o{ carts : "selected in"
    restaurants ||--o{ order_confirmations : "for"
    restaurants ||--o{ orders : "fulfills"

    carts ||--o{ cart_items : "contains"
    dishes ||--o{ cart_items : "referenced by"

    order_confirmations ||--o| orders : "consumed by (unique)"
    orders ||--o{ order_items : "contains"
    dishes ||--o{ order_items : "snapshot of"
    orders ||--o{ order_status_history : "logs"

    users {
        string id PK
        string name
        string email UK "ix_users_email"
        string password_hash
        string city
        string delivery_address
        float lat "nullable"
        float lng "nullable"
        string diet "veg|jain|eggetarian|nonveg"
        jsonb allergens
        int default_budget
        timestamptz created_at
        timestamptz updated_at
    }

    restaurants {
        string id PK "R001..R120"
        string name
        string city "indexed"
        string cuisine "indexed"
        text description "untrusted text"
        float lat
        float lng
        float rating
        string open_hours
        boolean is_open "indexed"
        int price_band "1..4"
    }

    dishes {
        string id PK "D0001..D3000"
        string restaurant_id FK "ON DELETE CASCADE"
        string name
        string veg_type "indexed"
        boolean jain_friendly "indexed"
        int spice_level "0..5"
        jsonb allergens "nullable (null = unknown)"
        int price
        int prep_minutes
        float rating
    }

    carts {
        string id PK
        string user_id FK "UNIQUE, ON DELETE CASCADE"
        string restaurant_id FK "nullable"
        timestamptz updated_at
    }

    cart_items {
        string id PK
        string cart_id FK "ON DELETE CASCADE, indexed"
        string dish_id FK
        int quantity "CHECK quantity >= 1"
    }

    order_confirmations {
        string id PK "conf_..."
        string user_id FK "ON DELETE CASCADE, indexed"
        string restaurant_id FK
        string cart_snapshot_hash "SHA-256"
        jsonb snapshot_json
        int subtotal
        int delivery_fee
        int total
        boolean requires_budget_escalation
        timestamptz expires_at
        timestamptz consumed_at "nullable"
        timestamptz invalidated_at "nullable"
        timestamptz created_at
    }

    orders {
        string id PK "ORD-..."
        string user_id FK "ON DELETE CASCADE, indexed"
        string restaurant_id FK
        string confirmation_id FK "UNIQUE, nullable"
        string status "indexed"
        int subtotal
        int delivery_fee
        int total
        int eta_minutes
        string delivery_address
        timestamptz created_at
        timestamptz updated_at
    }

    order_items {
        string id PK
        string order_id FK "ON DELETE CASCADE, indexed"
        string dish_id FK
        string dish_name
        int unit_price
        int quantity
        int line_total
    }

    order_status_history {
        string id PK
        string order_id FK "ON DELETE CASCADE, indexed"
        string status
        text note
        timestamptz created_at
    }

    conversations {
        string id PK
        string user_id FK "ON DELETE CASCADE, indexed"
        string title
        jsonb messages_json
        timestamptz created_at
        timestamptz updated_at
    }
```

## Key Constraints & Indexes

- **`users.email`**: Unique index (`ix_users_email`) prevents duplicate accounts.
- **`carts.user_id`**: Unique constraint enforces one active cart per user (single-restaurant cart model).
- **`cart_items`**: `UNIQUE(cart_id, dish_id)` (`uq_cart_items_cart_dish`) and `CHECK (quantity >= 1)` (`ck_cart_items_quantity_positive`).
- **`orders.confirmation_id`**: Unique FK guarantees a confirmation ID can never be consumed by two orders even under race conditions.
- **`dishes.allergens`**: Nullable JSONB/JSON; `NULL` indicates missing allergen metadata and **fails closed** (treated as unsafe) whenever a user has any blocked allergens.
