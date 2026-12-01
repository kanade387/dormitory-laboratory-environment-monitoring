# 前端二 · 告警记录页完成报告

项目：宿舍 / 实验室环境卫士  
日期：2026 年 12 月 1 日  
分支：`feat/frontend-alerts`  
任务与提交：[Issue #3](https://github.com/kanade387/dormitory-laboratory-environment-monitoring/issues/3) · [PR #9](https://github.com/kanade387/dormitory-laboratory-environment-monitoring/pull/9)

## 实现内容

`frontend/alerts.html` 提供告警列表、监测点筛选、手动刷新和详情。列表显示监测点、触发时间、告警原因和通知结果。详情补充告警编号及联动结果。通知的待处理、已模拟、已发送和发送失败状态均有文字标签。

页面默认调用 `GET /api/alerts`。筛选房间时通过 `room` 查询参数向后端请求该房间的告警，沿用后端倒序返回的最新记录。切换筛选会取消上一次请求，防止旧结果覆盖当前列表。页面提供加载、空列表和失败重试提示。

## 验证与演示

- `npm test` 通过。页面脚本模拟测试覆盖筛选参数、过期响应、原因翻译、通知结果、详情、空列表和失败重试。
- 浏览器视觉布局尚未实测。
- 演示时运行 `npm start`，在实时监控页给实验室 201 应用「烟雾」。打开 `/alerts`，筛选实验室 201，检查新记录并点击「查看」，核对原因、通知与联动结果。
