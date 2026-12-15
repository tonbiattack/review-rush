from dataclasses import FrozenInstanceError

from app.config import RetryConfig

config = RetryConfig()
assert (config.attempts, config.delay_seconds) == (3, 0.5)

custom = RetryConfig(attempts=5, delay_seconds=0)
assert custom.attempts == 5

for invalid in (lambda: RetryConfig(attempts=0), lambda: RetryConfig(delay_seconds=-1)):
    try:
        invalid()
    except ValueError:
        pass
    else:
        raise AssertionError("invalid configuration must raise ValueError")

try:
    config.attempts = 1
except FrozenInstanceError:
    pass
else:
    raise AssertionError("RetryConfig must be frozen")
