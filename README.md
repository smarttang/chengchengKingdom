# 诚诚王国

为 7 岁孩子准备的**新年礼物**：结合基地建设 + 算术消除 + 收集养成的教育小游戏。当时主要给我儿子准备的一个小礼物，玩着开心就好，他也很开心。目的达到了，就开源了。

- **基地**：等轴视角建造能量塔、恐龙实验室、栖息地，用金币升级。
- **巡逻**：玩「凑 10」消除（连线数字和为 10），打败小怪兽，赚金币。
- **素材**：界面为高饱和度太空蓝/紫风格，可替换为 [Kenney 免费素材](https://kenney.nl/assets)（如 Space Kit、Isometric 系列），避免低质图标。

---

## 一键启动（Docker Compose）

在项目根目录执行：

```bash
docker-compose up -d
```

首次会构建前端与后端镜像并启动 MySQL、Redis、RabbitMQ。等待约 1～2 分钟后访问：

- **游戏**: http://localhost:3000  
- 后端 API: http://localhost:8080  

在 iPad 上玩时，在同一局域网下用电脑 IP 访问，例如：`http://192.168.1.100:3000`，并可将该页面「添加到主屏幕」当 PWA 使用。

---

## 本地开发

### 依赖

- Node 18+、Go 1.21+、Docker（用于 MySQL/Redis/RabbitMQ）

### 1. 启动基础设施

```bash
docker-compose up -d mysql redis rabbitmq
```

### 2. 后端

```bash
cd backend
go mod tidy   # 需联网
go run .
```

默认连接：`localhost:3306`（MySQL）、`localhost:6379`（Redis）、`localhost:5672`（RabbitMQ）。

### 3. 前端

```bash
cd frontend
npm install
npm run dev
```

浏览器打开 http://localhost:5173，Vite 已配置 `/api` 代理到 `http://localhost:8080`。

---

## 基地素材（Kenney Hexagon Kit）

基地页面已使用 [Kenney Hexagon Kit](https://kenney.nl/assets/hexagon-kit)：

- **背景**：`Sample.png` 作为基地主视觉，孩子一进来就能看到温馨的六边形世界。
- **建筑**：使用 Previews 中的 2D 预览图：
  - 能量塔 → `building-tower.png`
  - 恐龙实验室 → `building-farm.png`
  - 栖息地 → `building-house.png`

若你已下载 Hexagon Kit，将以下文件复制到 `frontend/public/hex/` 即可（项目已预置一份）：

- `Sample.png`（根目录）
- `Previews/grass.png`、`Previews/building-tower.png`、`Previews/building-farm.png`、`Previews/building-house.png`

或直接从项目内的 `kenney_hexagon-kit/` 复制：

```bash
cp kenney_hexagon-kit/Sample.png frontend/public/hex/
cp kenney_hexagon-kit/Previews/grass.png kenney_hexagon-kit/Previews/building-*.png frontend/public/hex/
```

所有 Kenney 素材为 CC0，可商用、可修改。

---

## 技术栈

- **前端**: React 18 + Vite + TypeScript + Tailwind CSS + Framer Motion + Zustand  
- **后端**: Go (Gin) + GORM  
- **数据**: MySQL 8、Redis、RabbitMQ（建筑升级事件队列）  

---

## 致诚诚

祝你新年快乐，在游戏里一边巡逻一边学数学、建基地，玩得开心。
