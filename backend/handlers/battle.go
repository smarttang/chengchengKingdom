package handlers

import (
	"net/http"

	"galaxy-ark/backend/db"
	"galaxy-ark/backend/models"

	"github.com/gin-gonic/gin"
)

type BattleCompleteReq struct {
	Score   int  `json:"score"`
	SumUsed int  `json:"sum_used"`
	Correct bool `json:"correct"`
}

func BattleComplete(c *gin.Context) {
	uid, ok := getUserID(c)
	if !ok {
		return
	}
	var req BattleCompleteReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "参数错误"})
		return
	}
	if req.Score < 0 {
		req.Score = 0
	}

	var user models.User
	if err := db.DB.First(&user, uid).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "用户不存在"})
		return
	}

	goldEarned := req.Score * 5
	if req.Correct && req.Score > 0 {
		goldEarned += 10
	}
	user.Gold += goldEarned
	db.DB.Save(&user)

	c.JSON(http.StatusOK, gin.H{
		"gold_earned": goldEarned,
		"gold":        user.Gold,
		"level":       user.Level,
	})
}
