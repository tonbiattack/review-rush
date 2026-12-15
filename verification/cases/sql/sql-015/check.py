import sqlite3

sql = open("queries/department_headcount.sql", encoding="utf-8").read().strip().rstrip(";")

conn = sqlite3.connect(":memory:")
conn.executescript(
    """
    CREATE TABLE departments (id INTEGER PRIMARY KEY, name TEXT NOT NULL);
    CREATE TABLE employees (
      id INTEGER PRIMARY KEY,
      department_id INTEGER,
      active INTEGER NOT NULL
    );
    INSERT INTO departments (id, name) VALUES
      (1, 'sales'),
      (2, 'dev'),
      (3, 'general');
    INSERT INTO employees (id, department_id, active) VALUES
      (10, 1, 1),
      (11, 1, 1),
      (12, 2, 0),
      (13, NULL, 1);
    """
)

rows = conn.execute(sql).fetchall()
assert rows == [(1, "sales", 2), (2, "dev", 0), (3, "general", 0)], rows
