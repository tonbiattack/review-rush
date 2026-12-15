package http

import "testing"

func TestClamp(t *testing.T) {
	cases := []struct {
		page, size     int
		wantPage, want int
	}{
		{0, 0, 1, 20},
		{2, 500, 2, 100},
		{3, 50, 3, 50},
	}
	for _, c := range cases {
		page, size := Clamp(c.page, c.size)
		if page != c.wantPage || size != c.want {
			t.Fatalf("Clamp(%d, %d) = (%d, %d), want (%d, %d)", c.page, c.size, page, size, c.wantPage, c.want)
		}
	}
}
