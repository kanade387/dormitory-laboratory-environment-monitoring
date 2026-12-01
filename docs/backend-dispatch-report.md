# 后端三 · 告警处置与历史查询完成报告

项目为「宿舍 / 实验室环境卫士」。工作分支为 `feat/backend-dispatch`。开发任务及代码见 [Issue #2](https://github.com/kanade387/dormitory-laboratory-environment-monitoring/issues/2) 和 [PR #10](https://github.com/kanade387/dormitory-laboratory-environment-monitoring/pull/10)。

本文使用「实验室 201 从正常切换到烟雾」作为共同案例。示例的时间和编号用于说明字段关系。现场演示以实际输出为准。

## 职责与处理顺序

`backend/dispatch.mjs` 接收规则生成的事件。它先在 SQLite 的 `alerts` 表写入房间、原因与触发时间并取得告警编号，再记录模拟联动结果。配置邮件时，异步向 Resend 邮件 API 提交请求，采集和历史查询可以继续。通知请求最多等待 5 秒。收到 HTTP 成功并有消息编号后，更新同一条记录的通知状态。

| 通知状态 | 含义 | 触发条件 |
|---|---|---|
| `pending` | 待处理 | 告警已入库，邮件请求尚未完成 |
| `simulated` | 已模拟 | 未启用真实邮件，直接记录演示结果 |
| `sent` | 邮件服务已受理 | HTTP 成功且邮件服务返回消息编号 |
| `failed` | 发送失败 | HTTP 错误、网络异常、超时或响应缺少消息编号 |

`actionStatus` 与通知状态独立。联动在当前版本记录为 `simulated`。邮件服务受理后，是否到达收件箱需要单独确认。进程在发送期间被强制中止时，记录可能停留在 `pending`，当前没有重发队列。

## 查询协议与共同案例

`GET /api/alerts` 按新到旧返回最多 50 条。用 `GET /api/alerts?room=lab-201` 筛选实验室 201，非法房间返回 HTTP 400。以下是实验室 201 切换到烟雾后，在默认模拟模式下的一条示例告警。

```json
{
  "items": [
    {
      "id": 12,
      "room": "lab-201",
      "triggeredAt": "2026-12-01T06:00:00.000Z",
      "reasons": [
        "smoke"
      ],
      "notificationStatus": "simulated",
      "actionStatus": "simulated"
    }
  ]
}
```

`triggeredAt` 沿用触发告警的读数采样时间。`reasons` 来自规则模块。历史查询由前端二调用，列表显示通知结果，详情还显示联动结果。

## 配置、验证与演示

无邮件配置时，运行 `npm start` 即可模拟演示。真实邮件通过 Resend 邮件 API。启动服务前设置 `RESEND_API_KEY`、`ALERT_EMAIL_FROM` 和 `ALERT_EMAIL_TO`，发件地址需符合服务的验证要求。凭据仅在服务环境中使用。配置完成后，在首页依次切换实验室至正常、烟雾，再到告警页筛选实验室，核对状态及收件箱。[Resend 发送邮件 API](https://resend.com/docs/api-reference/emails/send-email)

| 验收项 | 已有结果 |
|---|---|
| 未启用邮件 | 模拟通知与联动记录测试通过 |
| 模拟受理成功 | 验证请求携带授权信息、收发件地址和告警内容；同一历史记录从 `pending` 更新为 `sent` |
| 模拟发送失败 | HTTP 错误、网络故障、缺少消息编号均记录为 `failed` |
| 历史路由 | 房间筛选、无效参数和状态可查检查通过 |
| 真实邮件到达收件箱 | 待配置实际凭据后联调 |

PPT 可用结论：**告警先留存，再异步通知；即使通知失败，仍可在历史中追溯原告警与处置结果。**
