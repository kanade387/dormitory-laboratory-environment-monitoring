# 宿舍 / 实验室环境卫士

IoT 小组作业。系统每 5 秒模拟两处监测点的温度、湿度和烟雾读数，按阈值和组合规则产生告警，经 SQLite 保存后在网页上展示。

## 快速运行

需要 Node.js 24 或更新版本，无第三方依赖。

```sh
npm test
npm start
```

打开 [实时监控](http://127.0.0.1:3000/) 并选一个房间切换至「烟雾」或「高温高湿」。打开 [告警记录](http://127.0.0.1:3000/alerts) 查看触发原因及模拟处置结果。保持相同异常只产生一条告警，切回正常再触发可产生新记录。首次启动自动创建 `data/monitor.sqlite`。服务默认仅监听本机。

**基线范围**　模拟采集、阈值决策、数据库和两个页面已跑通，通知与联动以模拟结果展示。真实钉钉或邮件通知由告警处置工作包接入。真实传感器和 LLM 处置建议属于拓展。

## 三层结构与六个工作包

每个工作包由一位成员从实现负责到验收。工作量百分比包含本模块开发和联调时间，为相对估算。

| 角色 | 工作分支 | 主要维护文件 | 工作内容与验收 | 工作量 |
|---|---|---|---|---:|
| 前端 1 | `feat/frontend-monitor` | `frontend/monitor.html` | 完善实时监控页的房间状态展示和刷新提示。切换演示场景后可在页面查到新读数。 | 15% |
| 前端 2 | `feat/frontend-alerts` | `frontend/alerts.html` | 完善告警记录页、房间筛选和详情。可查到原因、时间和通知结果。 | 15% |
| 后端 1 | `feat/backend-collection` | `backend/collect.mjs`，采集相关路由 | 负责模拟采集、场景切换和最新读数接口。能分别演示各类读数且房间间互不影响。 | 18% |
| 后端 2 | `feat/backend-rules` | `backend/rules.mjs` | 负责规则配置和重复告警抑制。验证正常、首次异常、持续异常、恢复后重新异常。 | 18% |
| 后端 3 | `feat/backend-dispatch` | `backend/dispatch.mjs`，告警历史路由 | 接通钉钉或邮件其中一种，记录通知成功或失败与模拟联动结果，维护历史查询接口。 | 20% |
| 数据库 | `feat/database` | `db/` | 负责两张表、初始化、演示数据和数据访问函数。空库能初始化并完成写入、查询和更新。 | 14% |

前端 1 对接后端 1，前端 2 对接后端 3。后端统一通过 `db/store.mjs` 调用数据库。采集与告警历史各自维护 `server.mjs` 中对应的路由，共用启动代码的改动提前同步。

## 联调接口

| 请求 | 返回数据 |
|---|---|
| `GET /api/readings/latest` | `{ items: Reading[] }`，每个房间最近写入的一条读数 |
| `GET /api/alerts` 或 `GET /api/alerts?room=lab-201` | `{ items: Alert[] }`，倒序返回最近 50 条 |
| `POST /api/demo/scenario?room=lab-201&scenario=smoke` | `{ room, scenario }`，立即采集。场景为 `normal`、`smoke` 或 `combined` |

```text
Reading = { room, sampledAt, temperatureC, humidityPercent, smoke }
AlertEvent = { room, triggeredAt, reasons }
Alert = { id, ...AlertEvent, notificationStatus, actionStatus }
```

- 时间用 UTC ISO 8601，页面转为本地时间。温度为摄氏度，湿度为 0–100 的百分数，`smoke` 为布尔值。
- 房间标识为 `dorm-101` 与 `lab-201`。告警原因是字符串数组，基线包括 `smoke`、`high_temperature` 和 `heat_and_humidity`。
- `notificationStatus` 的值为 `pending`、`simulated`、`sent` 或 `failed`。`actionStatus` 在基线使用 `pending` 或 `simulated`。
- 请求失败返回相应 HTTP 状态和 `{ error }`。修改字段、状态值或数据访问函数签名时，先通知对接人，再同步更新此处和测试。
- SQLite 使用 `sensor_readings` 和 `alerts` 两张表。设备阈值由规则模块管理。

## 分支与提交规范

1. 克隆仓库，用 `git fetch origin` 更新分支，再用 `git switch --track origin/<工作分支>` 切到自己的分支。
2. 日常开发提交到各自的 `feat/...` 分支。每次提交聚焦一项改动，例如 `feat(rules): add combined threshold`。
3. 推送分支后，向 `main` 提交 PR。说明改动、接口影响和验证步骤，由对接同学核对后合并。共用文件产生冲突时先同步已合并的改动。
4. 合并前运行 `npm test`，再用 `npm start` 验证自己的页面或业务流程。不要提交本地库文件、环境变量文件或通知凭据。

最终演示顺序为切换异常场景、查看实时读数、查看新增告警、核对处置结果、验证持续异常去重与恢复后再次告警。
