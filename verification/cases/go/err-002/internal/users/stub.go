package users

import "fmt"

type User struct {
	ID int
}

func (r *Repo) load(id int) (*User, error) {
	if id == 1 {
		return nil, fmt.Errorf("db: %w", ErrNotFound)
	}
	return &User{ID: id}, nil
}
