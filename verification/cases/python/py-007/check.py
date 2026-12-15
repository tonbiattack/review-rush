from app.items import add_item

assert add_item("a") == ["a"]
assert add_item("b") == ["b"], "the default list must not be shared between calls"

source = ["x"]
result = add_item("y", source)
assert result == ["x", "y"]
assert source == ["x"], "the caller's list must not be mutated"
