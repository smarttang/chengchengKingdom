package models

import "time"

type Pet struct {
	ID        uint      `gorm:"primaryKey" json:"id"`
	UserID    uint      `gorm:"index" json:"user_id"`
	Name      string    `gorm:"type:varchar(64)" json:"name"`
	Exp       int       `gorm:"default:0" json:"exp"`
	Stage     int       `gorm:"default:1" json:"stage"` // 1=幼崽 2=成年
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}
