package handlers

import (
	"net/http"
	"strconv"
	"time"

	"galaxy-ark/backend/db"
	"galaxy-ark/backend/models"

	"github.com/gin-gonic/gin"
)

// getUserID 从 X-User-Id header 获取当前用户 ID
func getUserID(c *gin.Context) (uint, bool) {
	s := c.GetHeader("X-User-Id")
	if s == "" {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "未登录"})
		return 0, false
	}
	id, err := strconv.ParseUint(s, 10, 64)
	if err != nil || id == 0 {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "无效用户"})
		return 0, false
	}
	return uint(id), true
}

// GetUserState 返回当前用户的完整游戏状态
func GetUserState(c *gin.Context) {
	uid, ok := getUserID(c)
	if !ok {
		return
	}

	var user models.User
	if err := db.DB.First(&user, uid).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "用户不存在"})
		return
	}

	var buildings []models.Building
	db.DB.Where("user_id = ?", uid).Find(&buildings)

	var pets []models.Pet
	db.DB.Where("user_id = ?", uid).Find(&pets)

	c.JSON(http.StatusOK, gin.H{
		"user":      user,
		"buildings": buildings,
		"pets":      pets,
	})
}

// SetCampLevel 设置营地等级（前端在升级或全灭降级时调用）
func SetCampLevel(c *gin.Context) {
	uid, ok := getUserID(c)
	if !ok {
		return
	}
	var req struct {
		Level int `json:"level"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "参数错误"})
		return
	}
	if req.Level < 1 {
		req.Level = 1
	}
	if req.Level > 100 {
		req.Level = 100
	}
	var user models.User
	if err := db.DB.First(&user, uid).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "用户不存在"})
		return
	}
	user.CampLevel = req.Level
	db.DB.Save(&user)
	c.JSON(http.StatusOK, gin.H{"camp_level": user.CampLevel})
}

// AddGold 增加金币（如击杀红人奖励）
func AddGold(c *gin.Context) {
	uid, ok := getUserID(c)
	if !ok {
		return
	}
	var req struct {
		Amount int `json:"amount"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || req.Amount <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "参数错误"})
		return
	}
	var user models.User
	if err := db.DB.First(&user, uid).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "用户不存在"})
		return
	}
	user.Gold += req.Amount
	db.DB.Save(&user)
	c.JSON(http.StatusOK, gin.H{"gold": user.Gold})
}

var shieldPrice = map[int]int{
	1: 50, 2: 90, 5: 200, 8: 300, 24: 500,
}

// BuyShield 金币购买守护，X 小时内红人不攻击
func BuyShield(c *gin.Context) {
	uid, ok := getUserID(c)
	if !ok {
		return
	}
	var req struct {
		Hours int `json:"hours"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "参数错误"})
		return
	}
	cost, ok := shieldPrice[req.Hours]
	if !ok {
		c.JSON(http.StatusBadRequest, gin.H{"error": "无效的守护时长，可选：1、2、5、8、24"})
		return
	}
	var user models.User
	if err := db.DB.First(&user, uid).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "用户不存在"})
		return
	}
	if user.Gold < cost {
		c.JSON(http.StatusBadRequest, gin.H{"error": "金币不足"})
		return
	}
	user.Gold -= cost
	now := time.Now()
	if user.ShieldEndAt != nil && user.ShieldEndAt.After(now) {
		*user.ShieldEndAt = user.ShieldEndAt.Add(time.Duration(req.Hours) * time.Hour)
	} else {
		end := now.Add(time.Duration(req.Hours) * time.Hour)
		user.ShieldEndAt = &end
	}
	db.DB.Save(&user)
	c.JSON(http.StatusOK, gin.H{"gold": user.Gold, "shield_end_at": user.ShieldEndAt})
}

// ClearAllData 清理所有用户存档（建筑全删，用户重置为初始状态）
func ClearAllData(c *gin.Context) {
	db.DB.Where("id > ?", 0).Delete(&models.Building{})
	db.DB.Where("id > ?", 0).Delete(&models.Pet{})
	var users []models.User
	db.DB.Find(&users)
	for i := range users {
		users[i].Gold = 100
		users[i].Energy = 50
		users[i].Level = 1
		users[i].CampLevel = 1
		users[i].Crystals = 0
		users[i].ShieldEndAt = nil
		db.DB.Save(&users[i])
	}
	c.JSON(http.StatusOK, gin.H{"ok": true, "message": "所有用户存档已清空"})
}
