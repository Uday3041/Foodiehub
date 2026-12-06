# FoodieHub — College DBMS Documentation & Viva Guide

## 1. Entity-Relationship (ER) Diagram

```mermaid
erDiagram
    USERS ||--o{ ORDERS : "places (1:N)"
    CATEGORIES ||--o{ FOOD : "contains (1:N)"
    ORDERS ||--|{ ORDER_ITEMS : "includes (1:N)"
    FOOD ||--o{ ORDER_ITEMS : "ordered in (1:N)"
    ORDERS ||--|| PAYMENTS : "paid via (1:1)"

    USERS {
        bigint user_id PK
        varchar name
        varchar email UK
        text password
        varchar phone
        varchar role
        timestamp created_at
    }

    CATEGORIES {
        bigint category_id PK
        varchar category_name UK
        text description
        timestamp created_at
    }

    FOOD {
        bigint food_id PK
        bigint category_id FK
        varchar food_name
        text description
        numeric price
        text image_url
        boolean is_available
        timestamp created_at
    }

    ORDERS {
        bigint order_id PK
        bigint user_id FK
        timestamp order_date
        numeric total_amount
        varchar order_status
        text delivery_address
    }

    ORDER_ITEMS {
        bigint order_item_id PK
        bigint order_id FK
        bigint food_id FK
        integer quantity
        numeric item_price
    }

    PAYMENTS {
        bigint payment_id PK
        bigint order_id FK
        varchar payment_method
        varchar payment_status
        timestamp payment_date
        numeric amount
    }
```

---

## 2. Database Schema & Constraints

| Table | Primary Key | Foreign Keys | Important Constraints |
|---|---|---|---|
| `users` | `user_id` | — | `email` UNIQUE, `role` defaults to `'customer'` |
| `categories` | `category_id` | — | `category_name` UNIQUE |
| `food` | `food_id` | `category_id` → `categories(category_id)` | `is_available` defaults to `true` |
| `orders` | `order_id` | `user_id` → `users(user_id)` | `order_status` defaults to `'Placed'` |
| `order_items` | `order_item_id` | `order_id` → `orders(order_id)`, `food_id` → `food(food_id)` | `CHECK (quantity > 0)` |
| `payments` | `payment_id` | `order_id` → `orders(order_id)` | `order_id` UNIQUE (enforces 1:1 with orders) |

---

## 3. Relationships Demonstrated

1. **One-to-Many (`1:N`):**
   - One `users` record places many `orders`.
   - One `categories` record contains many `food` items.
2. **Many-to-Many (`M:N`) via Junction Table (`order_items`):**
   - One order can contain many food items, and one food item can appear in many orders.
   - Resolved using `order_items(order_item_id, order_id, food_id, quantity, item_price)`.
3. **One-to-One (`1:1`):**
   - Each order has one corresponding payment record (`payments.order_id` is both a `FOREIGN KEY` and `UNIQUE`).

---

## 4. Normalization Proof (Up to 3NF)

- **1NF (First Normal Form):** Every column stores atomic values (no repeating groups or comma-separated food lists in `orders`). Each order item is stored in its own row in `order_items`.
- **2NF (Second Normal Form):** All tables use a single-column surrogate primary key (`user_id`, `category_id`, `food_id`, `order_id`, `order_item_id`, `payment_id`), so there are no partial functional dependencies.
- **3NF (Third Normal Form):** Non-key attributes depend only on the primary key — no transitive dependencies:
  - `category_name` lives in `categories` (referenced via `food.category_id`), not duplicated in `food`.
  - Customer `name` and `email` live in `users` (referenced via `orders.user_id`), not duplicated in `orders`.
  - Historical price at purchase time is preserved in `order_items.item_price` so future menu price changes do not alter past invoices.

---

## 5. Key SQL Queries Used in FoodieHub

### A. INNER JOIN (Food Menu with Category)
```sql
SELECT f.food_id, f.food_name, f.price, f.is_available, c.category_name
FROM food f
INNER JOIN categories c ON f.category_id = c.category_id
ORDER BY f.food_id;
```

### B. LEFT JOIN + GROUP BY + HAVING (Category Sales Report)
```sql
SELECT
  c.category_id,
  c.category_name,
  COUNT(DISTINCT f.food_id) AS dish_count,
  COALESCE(SUM(oi.quantity), 0) AS items_sold,
  COALESCE(SUM(oi.quantity * oi.item_price), 0) AS category_revenue
FROM categories c
LEFT JOIN food f ON f.category_id = c.category_id
LEFT JOIN order_items oi ON oi.food_id = f.food_id
GROUP BY c.category_id, c.category_name
HAVING COUNT(DISTINCT f.food_id) > 0
ORDER BY category_revenue DESC;
```

### C. Subquery (Dishes Priced Above Menu Average)
```sql
SELECT f.food_id, f.food_name, f.price, c.category_name
FROM food f
INNER JOIN categories c ON f.category_id = c.category_id
WHERE f.price > (SELECT AVG(price) FROM food)
ORDER BY f.price DESC;
```

### D. Views (`food_menu` and `order_summary_view`)
```sql
-- Existing view in Supabase
SELECT * FROM food_menu;

-- Order summary view with security_invoker = true
CREATE OR REPLACE VIEW public.order_summary_view
WITH (security_invoker = true) AS
SELECT
  o.order_id, o.order_date, o.order_status, o.total_amount,
  u.user_id, u.name AS customer_name, u.email AS customer_email,
  p.payment_method, p.payment_status,
  COALESCE(SUM(oi.quantity), 0)::int AS total_items
FROM public.orders o
INNER JOIN public.users u ON o.user_id = u.user_id
LEFT JOIN public.payments p ON p.order_id = o.order_id
LEFT JOIN public.order_items oi ON oi.order_id = o.order_id
GROUP BY o.order_id, o.order_date, o.order_status, o.total_amount,
         u.user_id, u.name, u.email, p.payment_method, p.payment_status;
```

---

## 6. Quick Viva Explanation Guide

1. **Why do we use `order_items`?** Because `orders` and `food` have a many-to-many relationship; `order_items` decomposes it into two `1:N` relationships and stores `quantity` and `item_price`.
2. **Why store `item_price` in `order_items` if `price` is already in `food`?** If the admin increases pizza price tomorrow, old customer bills must keep the price paid at checkout time.
3. **How do you prevent SQL injection?** Every PostgreSQL query in `backend/controllers/` uses parameterized placeholders (`$1, $2, ...`) via `pg.Pool.query(sql, params)`.
4. **Why is a transaction (`BEGIN` / `COMMIT` / `ROLLBACK`) used in `POST /api/orders`?** An order updates `orders`, `order_items`, and `payments`. If any insert fails, `ROLLBACK` prevents half-created orphan orders.
5. **How are passwords secured?** Using `bcrypt` salt + hashing (`bcrypt.hash`) before storing in `users.password`, and `bcrypt.compare` during login, issuing a signed JWT token.
