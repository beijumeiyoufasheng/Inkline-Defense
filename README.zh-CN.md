# 涂阵守卫 Inkline Defense

涂阵守卫是一个基于浏览器 Canvas 的塔防原型。玩家可以直接在地图上绘制地形、建造防御塔，并抵御逐步增强的敌人波次。

默认文档：英文 [README.md](./README.md)  
中文文档：当前文件

## 功能特性

- 在战场上绘制墙、水、火三类墨迹。
- 墙会改变敌人路线；水和火只在敌人经过时生效，不会导致虚线路径重新构造。
- 擦除或清空墨迹会返还已投入的墨水。
- 放置防御塔前会预览攻击范围和攻击力。
- 每个 8x8 区块最多放置 2 座塔，避免单点无限堆塔。
- 支持回放绘制和建塔操作。
- 敌人包含普通怪、迅捷怪、盾兵、免疫减速怪和首领怪。
- 共 10 波，敌人生命、速度、路线入口和波次组成会随难度提升。

## 玩法说明

1. 在准备阶段绘制地形。
2. 使用墙改变敌人路线，使用水减速，使用火造成持续伤害。
3. 选择防御塔并开启放置塔模式，查看攻击范围和攻击力预览。
4. 路径有效时点击开始波次。
5. 守住 10 波即可通关。

地图上的金色虚线表示当前敌人路线。如果墙完全堵死路径，则无法开始波次。

## 环境要求

- Node.js 18 或更高版本。
- 支持 ES Module 和 Canvas 的现代浏览器。

当前原型没有外部运行时依赖，因此不需要执行 npm 安装。

## 安装说明

克隆仓库：

```bash
git clone <repository-url>
cd "Inkline Defense"
```

如果已经拥有源码目录，则无需额外安装步骤。

## 本地运行

启动本地静态服务器：

```bash
node server.mjs
```

打开：

```text
http://127.0.0.1:4173/
```

如需修改端口：

```bash
PORT=8080 node server.mjs
```

Windows PowerShell：

```powershell
$env:PORT=8080
node server.mjs
```

## 测试说明

运行核心玩法测试：

```bash
node --test tests/core.test.mjs
```

运行页面内容测试：

```bash
node --test tests/page-content.test.mjs
```

检查 JavaScript 语法：

```bash
node --check src/core.mjs
node --check src/app.mjs
node --check server.mjs
```

## 部署说明

本项目是静态浏览器游戏，推荐使用静态托管部署。

### 静态托管

将以下文件和目录上传到任意静态托管服务：

```text
index.html
styles.css
src/
```

可选平台包括 GitHub Pages、Netlify、Vercel 静态输出、Nginx、Apache，或任意可托管静态文件的对象存储服务。

需要确保 `.mjs` 文件以 JavaScript 模块方式提供。大多数现代静态托管服务会自动处理。如果使用自定义服务器，请将 `.mjs` 的内容类型设置为：

```text
text/javascript; charset=utf-8
```

### Node 静态服务器

用于小型私有部署或预览环境时，可以运行：

```bash
node server.mjs
```

内置服务器默认绑定 `127.0.0.1`。如果需要公开访问，可以在同一台机器上使用反向代理转发，或直接用生产 Web 服务器托管静态文件。

## 项目结构

```text
.
├── index.html
├── styles.css
├── server.mjs
├── src/
│   ├── app.mjs
│   └── core.mjs
├── tests/
│   ├── core.test.mjs
│   └── page-content.test.mjs
└── 地图涂鸦塔防设计文档.md
```

## 备注

- `src/core.mjs` 包含可测试的核心玩法规则。
- `src/app.mjs` 负责 Canvas 渲染、输入、界面状态、回放和游戏循环。
- `server.mjs` 是用于本地开发和预览的最小静态服务器。
