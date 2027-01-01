# 情感聊天分析助手（独立网页）

这是一个可部署到公网的独立网页项目，不依赖 ChatGPT 网页界面。支持粘贴聊天文本和上传单张聊天截图，返回课程指定的分析结构。

## 需要准备
- Node.js 20+
- OpenAI API Key（API 用量单独计费；ChatGPT 订阅不等于 API 额度）
- 一个支持 Node.js 的部署平台，例如 Render、Railway 或自有服务器

## 本地运行
1. 安装依赖：`npm install`
2. 设置环境变量：
   - `OPENAI_API_KEY=你的API密钥`
   - `OPENAI_MODEL=gpt-6.3-astra`（如账户不可用，可改成账户有权限的模型）
3. 启动：`npm start`
4. 浏览器打开 `http://localhost:3000`

## 部署到 Render（示例）
1. 将整个项目上传到自己的 GitHub 仓库。
2. 在 Render 新建 **Web Service**，连接该仓库。
3. Build Command 填 `npm install`，Start Command 填 `npm start`。
4. 在服务的 Environment 中添加 `OPENAI_API_KEY`；可选添加 `OPENAI_MODEL`。
5. 部署成功后，Render 会提供一个公网网址，可分享给别人使用。

## 安全与费用
- API Key 只放在服务器环境变量中，绝不要写进网页前端或分享给使用者。
- 每次分析都会产生 API 用量费用；建议在 API 平台设置预算/用量提醒，并按需增加登录、验证码或更严格的访问限制。
- 当前版本没有账号系统，公开网址可能被他人使用并消耗你的 API 额度。正式公开前建议增加访问口令或用户鉴权。
- 聊天截图可能包含个人隐私，上传前建议遮挡姓名、头像、手机号等信息。
