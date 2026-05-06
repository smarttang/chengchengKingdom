package queue

import (
	"encoding/json"
	"log"

	"github.com/streadway/amqp"
)

const queueName = "building_upgrades"

var conn *amqp.Connection
var ch *amqp.Channel

func Init(url string) error {
	var err error
	conn, err = amqp.Dial(url)
	if err != nil {
		return err
	}
	ch, err = conn.Channel()
	if err != nil {
		conn.Close()
		return err
	}
	_, err = ch.QueueDeclare(queueName, true, false, false, false, nil)
	return err
}

func Close() {
	if ch != nil {
		ch.Close()
	}
	if conn != nil {
		conn.Close()
	}
}

// PublishUpgradeFinished 发送建筑升级完成事件（可供消费者处理奖励等）
func PublishUpgradeFinished(buildingID uint) {
	if ch == nil {
		return
	}
	body, _ := json.Marshal(map[string]uint{"building_id": buildingID})
	err := ch.Publish("", queueName, false, false, amqp.Publishing{
		ContentType: "application/json",
		Body:        body,
	})
	if err != nil {
		log.Printf("queue publish: %v", err)
	}
}
