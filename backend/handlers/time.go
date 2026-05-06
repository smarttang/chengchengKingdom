package handlers

import (
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
)

// GetTime 返回服务器当前时间（用于昼夜与天气同步）
func GetTime(c *gin.Context) {
	now := time.Now()
	c.JSON(http.StatusOK, gin.H{
		"unix_sec": now.Unix(),
		"iso":      now.Format(time.RFC3339),
		"hour":     now.Hour(),
	})
}

// 天气类型：sunny / rain / storm / typhoon
// 按服务器时间每 30 分钟一个时段，确定性随机
func GetWeather(c *gin.Context) {
	now := time.Now()
	bucket := now.Unix() / 1800 // 每 30 分钟一变
	seed := int64(0)
	for x := bucket; x != 0; x /= 10 {
		seed = seed*31 + (x % 10)
	}
	if seed < 0 {
		seed = -seed
	}
	r := seed % 100
	var weatherType string
	switch {
	case r < 50:
		weatherType = "sunny"
	case r < 75:
		weatherType = "rain"
	case r < 90:
		weatherType = "storm"
	default:
		weatherType = "typhoon"
	}
	c.JSON(http.StatusOK, gin.H{
		"type":       weatherType,
		"until_unix": (bucket + 1) * 1800,
	})
}
