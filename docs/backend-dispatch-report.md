# 后端三 · 告警处置与历史查询完成报告

项目：宿舍 / 实验室环境卫士  
分支：`feat/backend-dispatch`  
任务：[Issue #2](https://github.com/kanade387/dormitory-laboratory-environment-monitoring/issues/2)

## 实现流程

规则模块产生告警事件后，处置模块先保存告警，再异步调用邮件 API。外部请求最多等待 5 秒。只有 HTTP 成功且邮件服务返回消息编号 时才记为 `sent`，此状态表示服务接受发送请求。其他情况记为 `failed`。发送期间通知状态为 `pending`，采集和查询仍可继续。联动结果记录为 `simulated`。

`GET /api/alerts` 按新到旧返回最多 50 条记录。可附加 `?room=lab-201` 按房间筛选，非法房间返回 HTTP 400。响应字段沿用前端二的约定，包含告警编号、房间、触发时间、原因、通知状态和联动状态。

## 启动与联调

- 未配置通知时，直接运行 `npm start`，通知和联动均显示为「已模拟」。
- 真实通知通过 Resend 邮件 API。设置 `RESEND_API_KEY`、`ALERT_EMAIL_FROM` 和 `ALERT_EMAIL_TO`，再运行 `npm start`。寄件地址须符合邮件服务的验证要求。密钥仅保存在服务进程的环境变量中。
- 在实时监控页先将实验室 201 切至正常，再切至烟雾。在告警记录页刷新并筛选实验室 201，对照状态和收件箱中的消息。

协议参考：[Resend 发送邮件 API](https://resend.com/docs/api-reference/emails/send-email)。

## 测试与限制

`npm test` 使用模拟的 HTTP 响应验证鉴权请求、消息内容、发送成功、HTTP 失败、响应缺少消息编号、网络异常、历史记录及默认模拟模式。本次未使用真实邮件凭据。服务在通知过程中被强制中止时，该记录可能停留在 `pending`，当前演示版没有重发队列。
