package main

import (
	"log"
	"os"

	"galaxy-ark/backend/db"
	"galaxy-ark/backend/queue"
	"galaxy-ark/backend/router"
	"galaxy-ark/backend/config"
)

func main() {
	cfg := config.Load()
	if err := db.Init(cfg.DSN); err != nil {
		log.Fatalf("DB init: %v", err)
	}
	defer db.Close()

	// Redis 可选，用于 session/缓存
	if cfg.RedisAddr != "" {
		if err := db.InitRedis(cfg.RedisAddr); err != nil {
			log.Printf("Redis init (optional): %v", err)
		} else {
			defer db.CloseRedis()
		}
	}

	// RabbitMQ 可选，用于建筑升级完成事件
	if cfg.RabbitMQURL != "" {
		if err := queue.Init(cfg.RabbitMQURL); err != nil {
			log.Printf("RabbitMQ init (optional): %v", err)
		} else {
			defer queue.Close()
		}
	}

	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}
	r := router.Setup()
	log.Printf("Galaxy Ark backend listening on :%s", port)
	if err := r.Run(":" + port); err != nil {
		log.Fatal(err)
	}
}
