# 宿舍 / 实验室环境卫士

这是用于课堂演示的 IoT 环境监测项目。浏览器可切换房间的模拟场景，服务按规则生成告警，SQLite 保存读数和处置结果。默认模拟通知，配置后可通过 Resend 发送邮件。

## 版本与更新记录

- **v0.1.1 · 2026-12-01（已更新到 `main`，Release 待发布）**：[PR #13](https://github.com/kanade387/dormitory-laboratory-environment-monitoring/pull/13) 修复告警入库失败后持续异常无法补报的问题。只有告警成功入库后才会启用去重，数据库恢复后同一异常可以补报。告警已入库但通知状态更新失败时会记录错误，避免创建重复记录。新增两项回归测试，Windows 上共 14 项自动测试通过。
- **[v0.1.0](https://github.com/kanade387/dormitory-laboratory-environment-monitoring/releases/tag/v0.1.0)**：首个可运行版本，包含模拟采集、规则告警、SQLite 存储和两个演示页面。

## 下载和启动

1. 从 [main 分支](https://github.com/kanade387/dormitory-laboratory-environment-monitoring/tree/main) 选择 **Code → Download ZIP**，或克隆仓库。要取得通过测试的 v0.1.1 快照，可 [下载此提交的 ZIP](https://github.com/kanade387/dormitory-laboratory-environment-monitoring/archive/cc179c27dcd07c774b55f2ad2fd2fe5f6d9bf46d.zip)。解压后进入包含 `package.json` 的目录。
2. 确认 `node --version` 返回 **v24 或更高版本**。项目使用 Node.js 自带的 HTTP、Fetch 和 SQLite，无需安装第三方依赖。
3. 运行 `npm start`。Windows PowerShell 若拦截 `npm.ps1`，可使用 `npm.cmd start`。
4. 打开 [实时监控](http://127.0.0.1:3000/) 或 [告警记录](http://127.0.0.1:3000/alerts)。默认只监听本机。若 3000 端口已占用，可在 PowerShell 中运行 `$env:PORT = '3001'` 后重新启动，并打开对应端口。
5. 演示完毕后，在服务终端按 `Ctrl+C` 停止。数据库保存在项目目录下的 `data/monitor.sqlite`，重启后可查询已存历史。

## 页面怎么用

| 目标 | 操作 | 应看到的结果 |
|---|---|---|
| 查看当前读数 | 打开「实时监控」 | 两个房间各有一张卡片，显示温度、湿度、烟雾和采样时间。页面每 5 秒查询一次，也可点「立即刷新」 |
| 触发烟雾告警 | 选实验室 201，先应用「正常」，再应用「烟雾」 | 实验室显示「检测到烟雾」，温度和湿度仍为 25 °C、55%。宿舍场景保持原值 |
| 查看本次处置 | 打开「告警记录」，筛选实验室 201，必要时点「刷新记录」，再点最新记录的「查看」 | 可核对告警编号、触发时间、原因、通知结果和联动结果。默认两项处置结果均为「已模拟」 |
| 验证去重 | 连续应用烟雾，或等待下一轮采集 | 采样时间继续更新，告警列表没有新增相同告警 |
| 验证恢复重报 | 切回正常，再切到烟雾 | 产生一条新烟雾告警，旧记录仍在 |
| 演示组合规则 | 应用「高温高湿」 | 目标房间为 38 °C、83%，烟雾为否。告警原因显示「高温高湿」 |

实时页读取失败时会提示重试，并保留上次成功显示的读数。告警历史页需手动刷新以查看最新通知结果。页面显示浏览器本地时间，数据库和接口使用 UTC。

## 监测数据从哪里来

`backend/collect.mjs` 为两个固定监测点生成读数。宿舍 101 对应 `dorm-101`，实验室 201 对应 `lab-201`。两个房间使用相同的场景数据，可独立切换。

| 场景 | 参数 | 温度 | 相对湿度 | 烟雾 |
|---|---|---:|---:|---|
| 正常 | `normal` | 25 °C | 55% | `false`，未检测到 |
| 烟雾 | `smoke` | 25 °C | 55% | `true`，检测到 |
| 高温高湿 | `combined` | 38 °C | 83% | `false`，未检测到 |

**烟雾数据由场景开关生成。** 代码将烟雾场景的 `smoke` 固定为布尔值 `true`，另外两种为 `false`。v0.1.0 没有接入真实烟感、温湿度传感器或外部数据源，也没有烟雾浓度、ppm 或颗粒物数据。温度、湿度同样来自固定场景值。采样时间取服务运行时的系统时间。

- 启动时两个房间均按正常场景立即采集，随后每 5 秒各追加一条读数。同一轮定时采集共用采样时间。
- 切换场景时立即写入目标房间的一条读数，后续定时采集沿用该房间的选项。场景选择存在进程内，重启后恢复正常。
- 在页面看到的「采样时间」来自数据库读数，「最近刷新」表示浏览器最近一次成功读取的时间。

## 告警如何判定和记录

服务每写入一条读数，就用 `backend/rules.mjs` 判断是否异常。

| 原因码 | 条件 |
|---|---|
| `smoke` | 烟雾为 `true` |
| `high_temperature` | 温度 ≥ 42 °C |
| `heat_and_humidity` | 温度 ≥ 35 °C，且相对湿度 ≥ 80% |

同一次采样命中多条规则时，生成一条告警并保存全部原因。每个房间单独去重。原因集合不变时抑制重复告警，原因集合改变时生成新告警。恢复正常会清除该房间的去重状态，恢复本身不生成告警。去重状态存在进程内。三个内置场景的最高温度是 38 °C，单项高温规则可通过测试验证，页面没有单项高温场景。

## SQLite 数据与演示导入

| 表 | 数据字段 |
|---|---|
| `sensor_readings` | `id` 写入编号、`room` 房间、`sampled_at` UTC 采样时间、`temperature_c` 摄氏温度、`humidity_percent` 相对湿度百分比、`smoke` 整数 0/1 |
| `alerts` | `id` 告警编号、`room` 房间、`triggered_at` UTC 触发时间、`reasons_json` 原因数组的 JSON 文本、`notification_status` 通知状态、`action_status` 联动状态 |

实时接口按写入编号取每个房间最新一条读数，并把烟雾字段转成布尔值。历史接口按写入编号倒序返回最多 50 条，指定房间时先筛选再取 50 条。50 条是**单次查询上限**。采样数据和告警都留在本地库中，v0.1.0 未设置自动清理。

| 命令 | 行为 |
|---|---|
| `npm run db:init` | 创建数据库及两张表。正常启动也会自动完成 |
| `npm run db:demo` | 仅当两张表均为空时，写入宿舍正常读数、实验室烟雾读数和一条实验室模拟烟雾告警。已有数据会跳过，写入失败会整体回滚 |

想预置历史告警，可在首次启动前运行 `npm run db:demo`。导入直接写入模拟状态，不触发通知。之后启动服务时，两张实时卡片会显示新采集的正常数据，预置烟雾告警仍可在历史页查看。

## 邮件怎么处理

### 默认模拟模式

三个邮件环境变量全部未设置时，服务保存告警，再把通知和联动结果写为 `simulated`。这个模式无需联网，不发送实际邮件，可完成整套课堂演示。v0.1.0 的设备联动始终是模拟记录。

### 开启真实邮件

服务通过 Resend 的 HTTP API 投递邮件。准备有发送权限的 API 密钥、符合 Resend 验证要求的发件地址，以及一个可核对的收件地址。在同一个 PowerShell 会话设置以下变量，替换示例中的占位值后启动。密钥只用于本机服务，不写入 README、代码或 Git 提交。[Resend 发送邮件文档](https://resend.com/docs/api-reference/emails/send-email)

```powershell
$env:RESEND_API_KEY = '替换成你的 Resend API 密钥'
$env:ALERT_EMAIL_FROM = 'alerts@替换成已验证的发件域'
$env:ALERT_EMAIL_TO = '替换成接收告警的邮箱'
npm start
```

三个值必须同时配置，部分配置会使服务启动报错。若要恢复模拟模式，停止服务，运行以下命令后重新启动。

```powershell
Remove-Item Env:RESEND_API_KEY, Env:ALERT_EMAIL_FROM, Env:ALERT_EMAIL_TO -ErrorAction SilentlyContinue
npm start
```

### 发送过程与状态

新告警先入库，再异步调用 `POST https://api.resend.com/emails`，不阻塞采集和查询。主题为「环境卫士告警 #编号」，正文包含房间 ID、UTC 触发时间和告警原因。请求发送给配置中的一个收件地址，超时为 5 秒。数据库保留处置状态，邮件服务返回的消息编号和错误详情不会写入告警记录。

| 数据库状态 | 页面文案 | 实际含义 |
|---|---|---|
| `pending` | 待处理 | 告警已记录，正在等待邮件请求完成 |
| `simulated` | 已模拟 | 使用默认模拟模式，或由演示命令预置 |
| `sent` | 已发送 | 邮件 API 返回成功响应和消息编号，表示服务已受理 |
| `failed` | 发送失败 | HTTP 错误、请求超时或网络失败，或响应无法解析、缺少消息编号 |

受理后请到收件箱或垃圾邮件分类核对实际结果。若显示「发送失败」，检查 API 密钥、发件域、收件地址及服务能否访问 Resend，再用「正常 → 烟雾」触发一条新告警。v0.1.0 无自动重试或投递回执；服务在请求期间被关闭时，原记录可能停留在「待处理」。项目已用模拟响应验证受理和失败路径，真实收件仍需配置后联调。

## 接口与实际返回格式

| 请求 | 参数及结果 |
|---|---|
| `GET /api/readings/latest` | 返回 `{ items: Reading[] }`，每个房间最近写入的一条读数 |
| `GET /api/alerts` | 返回 `{ items: Alert[] }`，最近 50 条 |
| `GET /api/alerts?room=lab-201` | 同样返回 `{ items: Alert[] }`，仅包含指定房间 |
| `POST /api/demo/scenario?room=lab-201&scenario=smoke` | 参数放在查询字符串，无需请求体。成功返回 `{"room":"lab-201","scenario":"smoke"}` |

在 PowerShell 可用 `curl.exe` 直接复现。以下命令会使用运行中的本机服务。若开启真实邮件，触发新告警时会向配置的地址发送邮件。

```powershell
curl.exe -X POST "http://127.0.0.1:3000/api/demo/scenario?room=lab-201&scenario=normal"
curl.exe -X POST "http://127.0.0.1:3000/api/demo/scenario?room=lab-201&scenario=smoke"
curl.exe "http://127.0.0.1:3000/api/readings/latest"
curl.exe "http://127.0.0.1:3000/api/alerts?room=lab-201"
```

以下各摘录一条 `items` 记录。编号和时间是样例值；示例采用默认模拟模式。

```json
{
  "room": "lab-201",
  "sampledAt": "2026-12-01T06:00:00.000Z",
  "temperatureC": 25,
  "humidityPercent": 55,
  "smoke": true
}
```

```json
{
  "id": 12,
  "room": "lab-201",
  "triggeredAt": "2026-12-01T06:00:00.000Z",
  "reasons": ["smoke"],
  "notificationStatus": "simulated",
  "actionStatus": "simulated"
}
```

告警的触发时间沿用对应采样时间。查询接口禁用缓存。错误响应为 `{ error: string }`，无效房间或场景返回 400，未知路径返回 404，服务异常返回 500。

## 测试

```sh
npm test
npm run test:integration
```

首版验收时 12 项自动测试全部通过。v0.1.1新增 2 项回归测试，14 项全部通过。集成测试使用临时 SQLite 数据库，直接调用应用路由，覆盖初始化、重复导入、房间隔离、场景切换、告警入库、历史查询、去重和恢复后重报。浏览器内的实际点击流程以及真实邮件收件，可按上面的步骤分别验收。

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

## 分支与提交规范

1. 克隆仓库，用 `git fetch origin` 更新分支，再用 `git switch --track origin/<工作分支>` 切到自己的分支。
2. 日常开发提交到各自的 `feat/...` 分支。每次提交聚焦一项改动，例如 `feat(rules): add combined threshold`。
3. 推送分支后，向 `main` 提交 PR。说明改动、接口影响和验证步骤，由对接同学核对后合并。共用文件产生冲突时先同步已合并的改动。
4. 合并前运行 `npm test`，再用 `npm start` 验证自己的页面或业务流程。不要提交本地库文件、环境变量文件或通知凭据。
