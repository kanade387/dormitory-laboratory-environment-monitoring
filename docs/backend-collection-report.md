# 后端一 · 模拟采集与实时查询完成报告

项目：宿舍 / 实验室环境卫士  
日期：2026 年 12 月 1 日  
分支：`feat/backend-collection`  
任务与提交：[Issue #5](https://github.com/kanade387/dormitory-laboratory-environment-monitoring/issues/5) · [PR #8](https://github.com/kanade387/dormitory-laboratory-environment-monitoring/pull/8)

## 任务与实现

负责宿舍 101 和实验室 201 的模拟采集、场景切换和最新读数查询。采集模块集中定义三组模拟数据。服务启动时采一轮，之后每 5 秒采集一次。定时采集的一轮读数共用一个 UTC 时间戳，分别写入 SQLite，再交给规则模块判断是否产生告警。

| 场景 | 温度 | 湿度 | 烟雾 |
|---|---:|---:|---|
| 正常 | 25 °C | 55% | 无 |
| 烟雾 | 25 °C | 55% | 有 |
| 高温高湿 | 38 °C | 83% | 无 |

切换场景时立即采集目标房间，另一房间按原有定时节奏更新。所选场景在当前服务进程内持续生效，重启后从正常场景开始。

## 接口与分工

- `GET /api/readings/latest` 返回 `{ items }`。每个房间返回一条最新记录，含房间 ID、采样时间、温度、湿度和烟雾布尔值。接口声明 `Cache-Control: no-store`。
- `POST /api/demo/scenario?room=lab-201&scenario=smoke` 返回 `{ room, scenario }`。房间或场景无效时返回 HTTP 400。
- `backend/collect.mjs` 负责场景和采集，`server.mjs` 负责启动和路由。数据库保存读数，规则和告警处置模块负责后续判断与记录。

## 验证结果

`npm test` 两项通过，覆盖默认采集、组合规则、持续异常去重、恢复后重报、目标房间单独写入和后续采样保持场景。另直接调用服务的路由处理函数，核对三种场景的读数、两房间隔离、无效参数返回 400 和告警记录。

## 演示步骤

1. 用 Node.js 24 或更新版本运行 `npm start`，打开 `http://127.0.0.1:3000/`。
2. 给实验室 201 应用「烟雾」，观察该房间立即更新。宿舍 101 的场景保持不变。
3. 切到「高温高湿」，确认实验室显示 38 °C、83%，再进入告警记录查看告警原因。
4. 切回「正常」，等待下一轮采集，确认实验室保持正常读数。
