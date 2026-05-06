package db

import (
	"log"
	"os"

	"galaxy-ark/backend/models"

	"gorm.io/driver/mysql"
	"gorm.io/gorm"
)

var DB *gorm.DB

func Init(dsn string) error {
	var err error
	DB, err = gorm.Open(mysql.Open(dsn), &gorm.Config{})
	if err != nil {
		return err
	}

	// 如果设置了 RESET_DB=1，清空旧表重建（清理脏数据）
	if os.Getenv("RESET_DB") == "1" {
		log.Println("RESET_DB=1: dropping and recreating tables")
		DB.Migrator().DropTable(&models.Building{}, &models.Pet{}, &models.User{})
	}

	return DB.AutoMigrate(
		&models.User{},
		&models.Building{},
		&models.Pet{},
	)
}

func Close() error {
	sqlDB, _ := DB.DB()
	return sqlDB.Close()
}
