package router

import (
	"github.com/gin-gonic/gin"
	"galaxy-ark/backend/handlers"
)

func Setup() *gin.Engine {
	r := gin.Default()
	r.Use(corsMiddleware())

	api := r.Group("/api")
	{
		api.POST("/auth/register", handlers.Register)
		api.POST("/auth/login", handlers.Login)

		api.GET("/time", handlers.GetTime)
	api.GET("/weather", handlers.GetWeather)
	api.GET("/user/state", handlers.GetUserState)
		api.POST("/user/spend-gold", handlers.SpendGold)
		api.POST("/user/set-camp-level", handlers.SetCampLevel)
		api.POST("/user/add-gold", handlers.AddGold)
		api.POST("/user/buy-shield", handlers.BuyShield)
		api.POST("/admin/clear-all-data", handlers.ClearAllData)
		api.POST("/building/construct", handlers.ConstructBuilding)
		api.POST("/building/upgrade", handlers.UpgradeBuilding)
		api.POST("/building/recycle", handlers.RecycleBuilding)
		api.POST("/building/destroy", handlers.DestroyBuilding)
		api.POST("/battle/complete", handlers.BattleComplete)
	}

	return r
}

func corsMiddleware() gin.HandlerFunc {
	return func(c *gin.Context) {
		c.Header("Access-Control-Allow-Origin", "*")
		c.Header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
		c.Header("Access-Control-Allow-Headers", "Content-Type, X-User-Id")
		if c.Request.Method == "OPTIONS" {
			c.AbortWithStatus(204)
			return
		}
		c.Next()
	}
}
