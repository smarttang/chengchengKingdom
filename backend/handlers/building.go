package handlers

import (
	"net/http"

	"galaxy-ark/backend/db"
	"galaxy-ark/backend/models"
	"galaxy-ark/backend/queue"

	"github.com/gin-gonic/gin"
)

type ConstructReq struct {
	Type string `json:"type"`
	PosX int    `json:"pos_x"`
	PosY int    `json:"pos_y"`
}

var buildCost = map[string]int{
	"building-house": 20, "building-cabin": 15, "building-farm": 25,
	"building-mill": 30, "building-tower": 35, "building-village": 40,
	"building-market": 30, "building-mine": 35, "building-sheep": 25,
	"building-smelter": 40, "building-archery": 30, "building-castle": 80,
	"building-watermill": 35, "building-wizard-tower": 60,
	"building-dock": 30, "building-port": 45,
	"building-walls": 50, "building-wall": 25,
}

func ConstructBuilding(c *gin.Context) {
	uid, ok := getUserID(c)
	if !ok {
		return
	}
	var req ConstructReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "参数错误"})
		return
	}
	cost, ok2 := buildCost[req.Type]
	if !ok2 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "未知建筑类型"})
		return
	}

	var user models.User
	if err := db.DB.First(&user, uid).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "用户不存在"})
		return
	}
	if user.Gold < cost {
		c.JSON(http.StatusBadRequest, gin.H{"error": "金币不足，去赚金币吧！"})
		return
	}

	// 每种建筑数量不能超过营地等级
	var sameTypeCount int64
	db.DB.Model(&models.Building{}).Where("user_id = ? AND type = ?", uid, req.Type).Count(&sameTypeCount)
	campLevel := user.CampLevel
	if campLevel < 1 {
		campLevel = 1
	}
	if sameTypeCount >= int64(campLevel) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "该类型建筑已达上限，请先升级营地"})
		return
	}

	b := models.Building{
		UserID: uid,
		Type:   models.BuildingType(req.Type),
		Level:  1,
		PosX:   req.PosX,
		PosY:   req.PosY,
	}
	if err := db.DB.Create(&b).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "建造失败"})
		return
	}

	user.Gold -= cost
	db.DB.Save(&user)

	c.JSON(http.StatusOK, gin.H{"building": b, "gold": user.Gold})
}

type UpgradeReq struct {
	BuildingID uint `json:"building_id"`
}

func UpgradeBuilding(c *gin.Context) {
	uid, ok := getUserID(c)
	if !ok {
		return
	}
	var req UpgradeReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "参数错误"})
		return
	}

	var b models.Building
	if err := db.DB.First(&b, req.BuildingID).Error; err != nil || b.UserID != uid {
		c.JSON(http.StatusBadRequest, gin.H{"error": "建筑不存在"})
		return
	}

	cost := b.Level * 20
	var user models.User
	db.DB.First(&user, uid)
	if user.Gold < cost {
		c.JSON(http.StatusBadRequest, gin.H{"error": "金币不足"})
		return
	}

	b.Level++
	user.Gold -= cost
	db.DB.Save(&b)
	db.DB.Save(&user)

	queue.PublishUpgradeFinished(b.ID)
	c.JSON(http.StatusOK, gin.H{"building": b, "gold": user.Gold})
}

func RecycleBuilding(c *gin.Context) {
	uid, ok := getUserID(c)
	if !ok {
		return
	}
	var req struct {
		BuildingID uint `json:"building_id"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "参数错误"})
		return
	}

	var b models.Building
	if err := db.DB.First(&b, req.BuildingID).Error; err != nil || b.UserID != uid {
		c.JSON(http.StatusBadRequest, gin.H{"error": "建筑不存在"})
		return
	}

	cost, exists := buildCost[string(b.Type)]
	if !exists {
		cost = 20
	}
	upgradeCosts := 0
	for i := 1; i < b.Level; i++ {
		upgradeCosts += i * 20
	}
	refund := (cost + upgradeCosts) / 2

	var user models.User
	db.DB.First(&user, uid)
	user.Gold += refund

	db.DB.Delete(&b)
	db.DB.Save(&user)

	c.JSON(http.StatusOK, gin.H{"refund": refund, "gold": user.Gold})
}

func SpendGold(c *gin.Context) {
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
	db.DB.First(&user, uid)
	if user.Gold < req.Amount {
		c.JSON(http.StatusBadRequest, gin.H{"error": "金币不足"})
		return
	}

	user.Gold -= req.Amount
	db.DB.Save(&user)

	c.JSON(http.StatusOK, gin.H{"gold": user.Gold})
}

// DestroyBuilding 建筑被击毁时删除（不返还金币）
func DestroyBuilding(c *gin.Context) {
	uid, ok := getUserID(c)
	if !ok {
		return
	}
	var req struct {
		BuildingID uint `json:"building_id"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "参数错误"})
		return
	}
	var b models.Building
	if err := db.DB.First(&b, req.BuildingID).Error; err != nil || b.UserID != uid {
		c.JSON(http.StatusBadRequest, gin.H{"error": "建筑不存在"})
		return
	}
	db.DB.Delete(&b)
	c.JSON(http.StatusOK, gin.H{"ok": true})
}
