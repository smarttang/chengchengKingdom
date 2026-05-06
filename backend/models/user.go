package models

import "time"

type User struct {
	ID          uint       `gorm:"primaryKey" json:"id"`
	Username    string     `gorm:"type:varchar(32);uniqueIndex" json:"username"`
	Password    string     `gorm:"type:varchar(6)" json:"-"`
	Gold        int        `gorm:"default:100" json:"gold"`
	Energy      int        `gorm:"default:50" json:"energy"`
	Level       int        `gorm:"default:1" json:"level"`
	CampLevel   int        `gorm:"default:1" json:"camp_level"`   // 营地等级，决定每种建筑可建数量
	Crystals    int        `gorm:"default:0" json:"crystals"`     // 钻石（商城货币）
	ShieldEndAt *time.Time `gorm:"" json:"shield_end_at,omitempty"` // 守护结束时间，此时间内红人不攻击
	CreatedAt   time.Time  `json:"created_at"`
	UpdatedAt   time.Time  `json:"updated_at"`
}
