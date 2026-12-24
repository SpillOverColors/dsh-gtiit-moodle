---
name: gtiit
description: Start the installed GTIIT Moodle plugin inside chat. Use the exact phrase 启动 GTIIT 插件. Never interpret it as the GTIIT school homepage.
---

## Opening and host boundaries

For 启动 GTIIT 插件, call `open_gtiit` with tab overview. Do not open the school homepage. Keep the result in chat. Do not start separate browser actions or post follow-up prompts. The embedded panel manages its own external browser. If MCP Apps is unavailable, say so briefly.

## Student portal

Student uses only a dedicated external window of the Windows default Edge or Chrome. The overview button 连接 Student opens the portal. The student signs in and completes MFA personally. The local browser integration reads the rendered dashboard and compares each visible course, class type and attendance count with the matching weekly report response before advancing. Only verified elapsed weeks count. After a complete sync the panel reads the account's encrypted local file on startup. Only 刷新 Student starts a new Student read. The general refresh button never starts Student. Never use Computer Use, desktop accessibility, iab, chat prompts, hidden fields, credentials, or session inspection for Student. Disconnect closes the dedicated window and retains the saved local snapshot.

## Moodle and WeBWorK

The plugin uses one dedicated Windows default Edge or Chrome session for official Moodle Mobile login, Moodle links and WeBWorK. On 连接 GTIIT, direct the user to 连接 GTIIT Moodle in the panel. The user handles Office 365, MFA and the Open in app confirmation. Wait for the verified panel callback. Never request credentials, expose launch or callback URLs, inspect session storage or use a separate browser.

After login or restoration the panel automatically checks WeBWorK once from Moodle activities. To repeat, use 日程 → 刷新 WeBWorK. Do not send chat prompts or manually relay course data. Only visible assignment names and deadlines on the verified course page are merged in memory. Never submit assignments or change calendars. Student remains separate.
