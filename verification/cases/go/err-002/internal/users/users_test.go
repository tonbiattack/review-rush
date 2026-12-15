package users

import "testing"

func TestHandleNotFound(t *testing.T) {
	if err := Handle(1); err != nil {
		t.Fatalf("a wrapped ErrNotFound must be handled, got %v", err)
	}
	if err := Handle(2); err != nil {
		t.Fatalf("unexpected error for an existing user: %v", err)
	}
}
