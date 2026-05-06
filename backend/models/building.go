package models

import "time"

type BuildingType string

const (
	BuildingEnergyTower BuildingType = "energy_tower" // 量子能量塔
	BuildingDinoLab     BuildingType = "dino_lab"     // 恐龙孵化室
	BuildingHabitat     BuildingType = "habitat"       // 栖息地
)

type Building struct {
	ID        uint         `gorm:"primaryKey" json:"id"`
	UserID    uint         `gorm:"index" json:"user_id"`
	Type      BuildingType `gorm:"type:varchar(64)" json:"type"`
	Level     int          `gorm:"default:1" json:"level"`
	PosX      int          `json:"pos_x"`
	PosY      int          `json:"pos_y"`
	UpgradeAt *time.Time   `json:"upgrade_at,omitempty"` // 升级完成时间（异步）
	CreatedAt time.Time    `json:"created_at"`
	UpdatedAt time.Time    `json:"updated_at"`
}
