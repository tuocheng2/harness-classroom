# Harness Classroom

Harness Classroom 将教师课堂管理接入原生 DeepSeek Harness。学生继续使用 Harness 的对话、工作区和工具，教师可管理登录批准、对话轮数、Token 用量和作品提交。

**作者：科学城春蕾学校 · 信息科技李老师** · **许可证：Zlib**

<p>
  <a href="https://github.com/tuocheng2/harness-classroom">项目源码</a> ·
  <a href="https://github.com/tuocheng2/harness-classroom/issues">问题反馈</a> ·
  <a href="LICENSE">许可证</a>
</p>

<p align="center"><img src="docs/screenshots/teacher-overview.png" alt="教师控制台课堂与模型设置" width="900"></p>

## 功能

- **原生学生工作台**：保留 Harness 的聊天、工作区和工具，学生端附带轻量课堂面板。
- **课堂准入**：学生输入姓名和课堂码，教师批准后开始使用。
- **按量管理**：设置默认或个人对话轮数，可选择开启 Token 总量限制，并查看每位学生的剩余进度。
- **两种连接方式**：教师机转发模型请求，或让学生机直连 DeepSeek 官方 API。
- **作品收集**：学生提交项目文件，教师在控制台查看并下载；服务端提供作品打包为 EXE 的接口。
- **免命令行启动**：教师和学生使用 Windows 启动程序，无需手动配置服务地址。

## 界面截图

截图使用临时演示数据，不包含真实学生名单或课堂记录。

### 教师设置课堂和模型

![教师控制台设置课堂码、连接方式、模型和额度](docs/screenshots/teacher-overview.png)

### 查看学生批准状态和剩余额度

![教师查看学生状态、剩余对话轮数和 Token 用量](docs/screenshots/teacher-students.png)

### 审核学生提交的作品

![教师控制台中的学生作品列表](docs/screenshots/teacher-submissions.png)

### 学生在 Harness 中登录课堂并查看用量

![Harness 学生端的课堂登录和用量面板](docs/screenshots/student-classroom.png)

### 学生提交作品

![学生提交作品后的课堂面板](docs/screenshots/student-upload.png)

## 快速开始

### 从源码构建

在 Windows 10 或 11 上安装 Node.js、npm 和 .NET Framework 编译工具，然后在项目根目录运行：

```powershell
.\scripts\setup.ps1
```

脚本会安装锁定版本的 Harness 依赖，并生成 `教师端.exe` 和 `student\启动.exe`。首次构建需要联网。

### 教师开课

1. 双击 `教师端.exe`，打开教师控制台。
2. 选择模型连接方式，设置模型、默认对话轮数和可选 Token 上限。
3. 添加学生名单，程序会生成 `学生端-课堂版.zip`。
4. 把学生包发给本班学生。教师端保持运行，并在控制台批准学生。
5. 在作品页查看学生提交的文件。

### 学生加入课堂

1. 解压教师发来的学生包。
2. 双击 `启动.exe`。
3. 在 Harness 课堂面板输入姓名和课堂码，等待教师批准。
4. 完成项目后，在课堂面板上交作品。

## 连接方式与用量

- **教师机转发**：DeepSeek API Key 保存在教师服务进程中，学生请求经教师机转发。
- **学生机直连**：模型请求从学生机发送至 DeepSeek 官方 API。生成的学生包会包含教师共享的 API Key，收到学生包的人可以提取该密钥。请只分发给本班学生，并在密钥泄露时及时轮换。

同一条 Harness 用户消息计为一轮，即使 Agent 在这一轮内发起多个模型调用。Token 用量依据模型返回的 usage 统计，服务商未返回 usage 时无法精确计量。

## 数据与隐私

- 教师端课堂数据库保存在 `teacher\data`，不包含在 Git 仓库中。
- 学生项目保存在学生机本地工作区，提交作品存放在教师机数据库中。
- 不要提交 API Key、`classroom.json`、课堂数据库、学生包、`node_modules` 或下载的 `node.exe`。

## 开发与测试

```powershell
student\node.exe --test teacher\classroom-control\student-gateway.test.mjs teacher\classroom-control\test.mjs
student\node.exe --check student\launch.mjs
student\node.exe --check student\plugin.mjs
student\node.exe --check teacher\classroom-control\index.js
.\scripts\verify-attribution.ps1
```

主要代码位于 `student\`、`teacher\classroom-control\` 和 `teacher\teacher-client.cs`。Windows 启动器由 `scripts\build-launchers.ps1` 构建。

## 版本更新

| 日期 / 版本 | 更新内容 |
| --- | --- |
| 2026-12-17 | 采用 Zlib 许可证，补充中文说明、功能截图和署名/图片溯源检查。 |
| 1.0.0 · 2026-12-16 | 发布教师控制台、学生课堂面板、用量管理和作品提交流程。 |

## 联系交流

AI+教育资源分享、作品指导、课题申报与教育交流，可通过以下方式联系。

<table>
  <tr>
    <td align="center"><a href="docs/assets/contact-xhs.jpg"><img src="docs/assets/contact-xhs.jpg" alt="小红书联系卡片，点击查看原图" width="180"></a><br><b>小红书</b></td>
    <td align="center"><a href="docs/assets/contact-wechat.png"><img src="docs/assets/contact-wechat.png" alt="微信联系二维码，点击查看原图" width="180"></a><br><b>微信</b></td>
  </tr>
</table>

## 许可证、署名与作品溯源

项目采用 [Zlib 许可证](LICENSE)。源码再发布时保留许可声明，修改版清楚标注，并遵守许可证中的来源说明要求。第三方软件包保留其各自的版权和许可证。

项目自有源码文件带有作者和 SPDX 许可标记，首页与功能截图保留来源水印。运行 `scripts\verify-attribution.ps1` 可检查署名、许可标记和截图文件完整性。此检查用于作品溯源，不能阻止文件被修改，也不属于数字签名。

替换或新增功能截图后，先运行 `student\node.exe scripts\watermark-screenshots.cjs` 写入 PNG 来源元数据并更新图片清单，再运行署名校验。

DeepSeek Harness 及其依赖由各自权利人维护，沿用上游许可。
