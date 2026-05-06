package config

import "os"

type Config struct {
	DSN        string
	RedisAddr  string
	RabbitMQURL string
}

func Load() Config {
	dsn := os.Getenv("DB_DSN")
	if dsn == "" {
		dsn = "ark:ark123@tcp(localhost:3306)/galaxy_ark?charset=utf8mb4&parseTime=True"
	}
	redisAddr := os.Getenv("REDIS_ADDR")
	if redisAddr == "" {
		redisAddr = "localhost:6379"
	}
	rabbitURL := os.Getenv("RABBITMQ_URL")
	if rabbitURL == "" {
		rabbitURL = "amqp://ark:ark123@localhost:5672/"
	}
	return Config{
		DSN:         dsn,
		RedisAddr:   redisAddr,
		RabbitMQURL: rabbitURL,
	}
}
