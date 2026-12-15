import sqlite3

sql = open("queries/orders.sql", encoding="utf-8").read().strip().rstrip(";")

conn = sqlite3.connect(":memory:")
conn.executescript(
    """
    CREATE TABLE orders (id INTEGER PRIMARY KEY, created_at TEXT NOT NULL);
    CREATE INDEX idx_orders_created_at ON orders(created_at);
    INSERT INTO orders (id, created_at) VALUES
      (1, '2025-12-31T23:59:59'),
      (2, '2026-01-01T00:00:00'),
      (3, '2026-01-01T12:00:00'),
      (4, '2026-01-02T00:00:00'),
      (5, '2026-01-02T03:00:00');
    """
)

rows = conn.execute(sql).fetchall()
assert rows == [(2, '2026-01-01T00:00:00'), (3, '2026-01-01T12:00:00')], rows

plan = conn.execute("EXPLAIN QUERY PLAN " + sql).fetchall()
plan_text = " ".join(str(row) for row in plan)
assert "idx_orders_created_at" in plan_text and "SEARCH orders" in plan_text, plan
assert "SCAN orders" not in plan_text, plan
