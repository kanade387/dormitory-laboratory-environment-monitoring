# 宿舍 / 实验室环境卫士

IoT 小组作业。系统每 5 秒模拟两处监测点的温度、湿度和烟雾读数，按阈值和组合规则产生告警，经 SQLite 保存后在网页上展示。

## v0.1.0 · 首个可运行版本

- 实时监控页显示宿舍 101 和实验室 201 的温度、湿度、烟雾状态和采样时间。
- 后端每 5 秒采集一次模拟读数。可从页面切换正常、烟雾和高温高湿场景，手动切换只立即更新所选房间。
- 支持烟雾、单项高温、高温高湿规则。持续相同异常只产生一条告警，恢复后可重新触发。
- SQLite 保存监测读数与告警历史。告警页支持按房间筛选和查看通知、联动详情。
- 默认模拟通知与联动。配置 Resend 后可请求发送真实邮件，真实收件仍待配置后验证。

真实传感器、实际设备联动和 LLM 处置建议可作为后续拓展。

## 快速运行

需要 **Node.js 24 或更新版本**，无需安装第三方依赖。

```sh
npm start
```

服务默认只监听本机，并自动创建 `data/monitor.sqlite`。打开 [实时监控](http://127.0.0.1:3000/)，给实验室 201 应用「烟雾」，确认监测卡片变化，再到 [告警记录](http://127.0.0.1:3000/alerts) 筛选实验室 201 并查看详情。持续烟雾时不会重复生成相同告警，切回正常后再次应用烟雾可生成新记录。

### 可选数据库命令

| 命令 | 用途 |
|---|---|
| `npm run db:init` | 创建数据库及两张表 |
| `npm run db:demo` | 向空库导入两条监测读数和一条模拟烟雾告警，可在启动服务前运行 |

数据库已有记录时，演示导入会自动跳过。启动后的新采样会成为实时页的最新数据，导入的告警仍可在历史页查询。

### 可选邮件通知

启动前设置 `RESEND_API_KEY`、`ALERT_EMAIL_FROM` 和 `ALERT_EMAIL_TO`。三个值均未设置时使用模拟模式。邮件状态 `sent` 表示邮件服务已受理，是否实际到达需核对收件箱。配置细节见[后端三报告](docs/backend-dispatch-report.md)。

## 测试

```sh
npm test
npm run test:integration
```

`npm test` 运行全部 12 项测试。单独运行集成测试时，脚本使用临时 SQLite 库并直接调用服务路由，覆盖两页入口、空库初始化、重复导入、房间隔离、告警入库与查询、去重及恢复后重报。测试使用模拟通知。浏览器点击流程和真实邮件收件可按上面的步骤单独验收。

## 三层结构与六个工作包

工作量百分比为开发和联调的相对估算。

| 角色 | 工作分支 | 主要维护文件 | 工作内容与验收 | 工作量 |
|---|---|---|---|---:|
| 前端 1 | `feat/frontend-monitor` | `frontend/monitor.html` | 完善实时监控页的房间状态展示和刷新提示。切换演示场景后可在页面查到新读数。 | 15% |
| 前端 2 | `feat/frontend-alerts` | `frontend/alerts.html` | 完善告警记录页、房间筛选和详情。可查到原因、时间和通知结果。 | 15% |
| 后端 1 | `feat/backend-collection` | `backend/collect.mjs`，采集相关路由 | 负责模拟采集、场景切换和最新读数接口。能分别演示各类读数且房间间互不影响。 | 18% |
| 后端 2 | `feat/backend-rules` | `backend/rules.mjs` | 负责规则配置和重复告警抑制。验证正常、首次异常、持续异常、恢复后重新异常。 | 18% |
| 后端 3 | `feat/backend-dispatch` | `backend/dispatch.mjs`，告警历史路由 | 通过邮件 API 发送告警，记录受理或失败状态与模拟联动结果，维护历史查询接口。 | 20% |
| 数据库 | `feat/database` | `db/` | 负责两张表、初始化、演示数据和数据访问函数。空库能初始化并完成写入、查询和更新。 | 14% |

前端 1 对接后端 1，前端 2 对接后端 3。后端统一通过 `db/store.mjs` 调用数据库。采集与告警历史各自维护 `server.mjs` 中对应的路由，共用启动代码的改动提前同步。

## 模块报告

| 技术层 | 独立报告 |
|---|---|
| 前端 | [实时监控](docs/frontend-monitor-report.md)、[告警记录](docs/frontend-alerts-report.md) |
| 后端 | [模拟采集](docs/backend-collection-report.md)、[异常判定](docs/backend-rules-report.md)、[告警处置](docs/backend-dispatch-report.md) |
| 数据库 | [SQLite 数据层](docs/database-report.md) |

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
- 房间标识为 `dorm-101` 与 `lab-201`。告警原因是字符串数组，包括 `smoke`、`high_temperature` 和 `heat_and_humidity`。
- `notificationStatus` 的值为 `pending`、`simulated`、`sent` 或 `failed`。`actionStatus` 使用 `pending` 或 `simulated`。
- 请求失败返回相应 HTTP 状态和 `{ error }`。修改字段、状态值或数据访问函数签名时，先通知对接人，再同步更新此处和测试。
- SQLite 使用 `sensor_readings` 和 `alerts` 两张表。设备阈值由规则模块管理。

## 分支与提交规范

1. 克隆仓库，用 `git fetch origin` 更新分支，再用 `git switch --track origin/<工作分支>` 切到自己的分支。
2. 日常开发提交到各自的 `feat/...` 分支。每次提交聚焦一项改动，例如 `feat(rules): add combined threshold`。
3. 推送分支后，向 `main` 提交 PR。说明改动、接口影响和验证步骤，由对接同学核对后合并。共用文件产生冲突时先同步已合并的改动。
4. 合并前运行 `npm test`，再用 `npm start` 验证自己的页面或业务流程。不要提交本地库文件、环境变量文件或通知凭据。
