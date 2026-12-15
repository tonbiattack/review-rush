import sqlite3

sql = open("queries/decrement_inventory.sql", encoding="utf-8").read().strip().rstrip(";")

conn = sqlite3.connect(":memory:")
conn.executescript(
    """
    CREATE TABLE inventory (
      product_id INTEGER PRIMARY KEY,
      on_hand INTEGER NOT NULL CHECK (on_hand >= 0)
    );
    INSERT INTO inventory (product_id, on_hand) VALUES (1, 5), (2, 2);
    """
)

cursor = conn.execute(sql, {"quantity": 3, "product_id": 1})
assert cursor.rowcount == 1, cursor.rowcount
assert conn.execute("SELECT on_hand FROM inventory WHERE product_id = 1").fetchone() == (2,)

# Insufficient stock: no rows updated and stock stays at 2.
cursor = conn.execute(sql, {"quantity": 3, "product_id": 2})
assert cursor.rowcount == 0, cursor.rowcount
assert conn.execute("SELECT on_hand FROM inventory WHERE product_id = 2").fetchone() == (2,)

# Exact stock: reaches zero without violating the CHECK constraint.
cursor = conn.execute(sql, {"quantity": 2, "product_id": 2})
assert cursor.rowcount == 1, cursor.rowcount
assert conn.execute("SELECT on_hand FROM inventory WHERE product_id = 2").fetchone() == (0,)
