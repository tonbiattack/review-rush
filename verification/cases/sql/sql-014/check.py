import sqlite3

sql = open("queries/open_tasks.sql", encoding="utf-8").read().strip().rstrip(";")

conn = sqlite3.connect(":memory:")
conn.executescript(
    """
    CREATE TABLE tasks (
      id INTEGER PRIMARY KEY,
      title TEXT NOT NULL,
      owner_id INTEGER,
      status TEXT NOT NULL
    );
    INSERT INTO tasks (id, title, owner_id, status) VALUES
      (1, 'unassigned open', NULL, 'open'),
      (2, 'mine open', 7, 'open'),
      (3, 'other open', 9, 'open'),
      (4, 'unassigned done', NULL, 'done'),
      (5, 'other done', 9, 'done');
    """
)

rows = conn.execute(sql, {"owner_id": 7}).fetchall()
assert rows == [(1, "unassigned open", None), (3, "other open", 9)], rows
