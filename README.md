# Harness Classroom

在信息课堂里让学生体验 AI Agent，常见难点是逐个配置账号、安装运行环境和管理 API 用量。Harness Classroom 把这些步骤收进教师端和学生启动包，教师下载课堂版、解压并双击教师端，学生端即可由教师端生成。学生解压后双击“启动.exe”，打开原生 Harness 工作台并输入姓名和课堂码，教师可以在控制台批准学生、按对话轮数管理额度、查看 Token 进度和审核作品。

学生端基于最新版 DeepSeek Harness，默认推荐 DeepSeek，也支持在教师控制台配置兼容的 API 服务地址和 API Key。

<p align="center">
  <a href="https://github.com/AteacherLi/harness-classroom/releases/latest/download/Harness-Classroom-Windows-v1.0.2.zip"><strong>⬇️ 下载 Windows 课堂版（解压即用）</strong></a>
</p>

<p align="center"><img src="docs/screenshots/student-classroom.png" alt="学生在 Harness 工作台中使用课堂控制面板" width="900"></p>

<p align="center">
  <a href="https://github.com/AteacherLi/harness-classroom/releases">全部版本</a> ·
  <a href="https://github.com/AteacherLi/harness-classroom/issues">问题反馈</a> ·
  <a href="LICENSE">Zlib 许可证</a>
</p>

## 教师如何使用

下载上方课堂版压缩包后完整解压，双击“教师端.exe”。教师端会自动启动课堂服务并打开控制台。教师在控制台设置 API 服务地址、API Key、模型和每位学生的默认对话轮数，可以按需打开 Token 总量限制。保存设置后，教师端会生成“学生端-课堂版.zip”，把这个压缩包发给学生即可。

学生端解压后双击“启动.exe”，浏览器会打开 Harness 工作台。学生输入姓名和课堂码，教师在控制台批准后开始使用。学生完成作品后，在右上角课堂面板选择作品文件并提交，教师可以查看作品、下载原文件、通过或退回审核，审核通过后生成 Windows EXE。

## 教师端能解决什么

教师只需要维护一套课堂配置，学生端的 Harness、Node.js 运行时和课堂插件都已经放进下载包。课堂服务可以按学生记录对话轮数和 Token 用量，教师能看到每个人的剩余额度进度条，随时暂停请求、重置额度或解绑设备。作品提交和审核集中在同一个后台页面，课堂活动可以直接围绕学生的 AI Agent 项目展开。

## 课堂界面

### 学生在 Harness 工作台中登录课堂并查看用量

截图包含完整 Harness 工作区和右上角课堂面板，学生可以在同一页面查看登录状态、剩余对话轮数、Token 用量和作品提交入口。

![学生在 Harness 工作台中使用课堂控制面板](docs/screenshots/student-classroom.png)

### 教师设置课堂和模型

教师端提供课堂码、连接方式、模型、API 服务地址、API Key、对话轮数和 Token 上限设置。学生端下载地址与课堂状态也会显示在首页。

![教师设置课堂与模型](docs/screenshots/teacher-overview.png)

### 教师查看学生额度

教师可以按学生查看批准状态、剩余对话轮数、Token 余量和最近活动，并进行暂停、恢复、重置次数和解绑操作。

![教师查看学生状态和剩余额度](docs/screenshots/teacher-students.png)

### 教师审核学生提交的作品

作品列表显示提交学生、时间、文件名和审核状态。教师可以下载原文件、通过或退回作品，审核通过后直接生成 EXE。

![教师查看、审核并导出学生作品](docs/screenshots/teacher-submissions.png)

## API 与连接方式

教师端支持教师机转发和学生机直连两种连接方式。API 服务地址、模型和 API Key 都在教师控制台配置，默认配置适合 DeepSeek Harness 的 Messages 接口，也可以按课堂网络环境改用兼容的服务地址。

直连模式会把共享 API Key 放进学生包，持有学生包的人可以提取该密钥。课堂使用时请只向本班学生分发，并在需要时轮换密钥。教师机转发模式由教师机统一转发模型请求，学生包中不包含共享 API Key。

课堂用量按对话轮数计算，一条学生消息计为一轮。教师可以额外开启 Token 总量限制，Token 用量以模型返回的 usage 为准。

## Windows 课堂版

课堂版压缩包已经包含学生端 Harness、锁定版本的 Node.js 运行时、课堂插件、教师服务和 Windows 启动程序。教师端和学生端都可以从图形界面启动，课堂使用时不需要安装 Node.js 或执行命令行脚本。

再次下载课堂版请使用 [GitHub Releases](https://github.com/AteacherLi/harness-classroom/releases)。

## 版本更新

| 版本 | 更新内容 |
| --- | --- |
| 1.0.2 · 2026-12-17 | 更新 GitHub 账号地址，修正解压目录中的教师服务端口冲突和学生包长路径生成问题。 |
| 1.0.1 · 2026-12-17 | 更新至 DeepSeek Harness 0.3.0-rc.3，完善作品审核与 EXE 导出流程，优化学生端课堂截图和 Windows 一键安装包。 |
| 1.0.0 · 2026-12-16 | 发布教师控制台、学生课堂面板、用量管理和作品提交流程。 |

## 联系交流

AI+教育资源分享、作品指导、课题申报与教育交流，可通过以下方式联系。

<table>
  <tr>
    <td align="center"><a href="docs/assets/contact-xhs.jpg"><img src="docs/assets/contact-xhs.jpg" alt="小红书联系卡片" width="180"></a><br><b>小红书</b></td>
    <td align="center"><a href="docs/assets/contact-wechat.png"><img src="docs/assets/contact-wechat.png" alt="微信联系二维码" width="180"></a><br><b>微信</b></td>
  </tr>
</table>

## 许可证

项目采用 [Zlib 许可证](LICENSE)。第三方软件包和 DeepSeek Harness 保留各自的版权与许可证声明。

本项目由科学城春蕾学校 · 信息科技李老师维护。作者信息见 [AUTHORS.md](AUTHORS.md)。
