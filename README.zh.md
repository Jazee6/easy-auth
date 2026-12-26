# Easy Auth

[English](./README.md) ｜ 中文

<img width="3588" height="1865" alt="Easy Auth 界面预览" src="https://github.com/user-attachments/assets/40277e51-b2f9-4483-9288-b6a78c1e13b8" />

Easy Auth 是面向 Cloudflare 的自托管统一身份入口与 OAuth 2.1 / OpenID Connect 授权服务器。

在线演示：<https://account.vuiki.com>

## 功能

- 开放或关闭注册、登录邮箱验证、密码重置与账户资料维护
- 本地密码与 Passkey 登录方式，可选 GitHub 和 Google
- 显式关联外部身份，不根据相同邮箱隐式合并账户
- 基于 TOTP 的双重验证、备用码、可信设备与运维恢复流程
- 账户会话查看、单会话终止与全部会话终止
- OAuth 2.1 / OpenID Connect 授权码流程、PKCE、刷新令牌和授权撤销
- 公共与机密 OAuth 客户端、Web 与 Native Redirect URI 管理
- 按应用设置访问名单，限定哪些账户可以登录
- 统一退出：账户退出或失去访问权限时通知应用
- 中英文界面与邮件，跟随应用请求或浏览器语言
- 面向管理员的账户、客户端、管理活动和安全活动界面
- Cloudflare Turnstile、D1 限流与面向 Cloudflare Free Tier 的部署方式

## 技术栈

- TanStack Start、React、TanStack Router
- Better Auth、OAuth Provider、Passkey
- Cloudflare Workers、D1、Turnstile
- Drizzle ORM、Tailwind CSS、shadcn/ui
- Resend、Bun、TypeScript

## 部署

需要准备 Cloudflare 账号、已验证发信域名的 [Resend](https://resend.com) 账号，以及这个实例要使用的域名。请先确定域名：更换后已有的 Passkey 会失效。

为该域名创建一个 Managed 类型的 [Turnstile](https://developers.cloudflare.com/turnstile/) Widget，然后用按钮或在本机部署。

### 一键部署

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/Jazee6/easy-auth)

Cloudflare 会把仓库复制到你的 Git 账号、创建 D1 数据库，并要求填写[配置](#配置)中的各项值。不使用的可选项请清空。

### 在本机部署

```bash
git clone https://github.com/Jazee6/easy-auth.git && cd easy-auth
bun install
bunx wrangler login
bunx wrangler d1 create easy-auth   # 询问是否修改 wrangler.jsonc 时选择否
cp .dev.vars.example .production.vars
# 填好 .production.vars 后运行：
bun run deploy --secrets-file .production.vars
```

`bun run deploy` 依次执行构建、数据库迁移和部署。这些值会保存在 Cloudflare，之后部署只需运行 `bun run deploy`。请妥善保管或删除 `.production.vars`；Git 已忽略该文件。

### 首次部署之后

1. 在 Worker 的 **Settings > Domains & Routes** 中，把 `BETTER_AUTH_URL` 的域名添加为自定义域名。使用 `workers.dev` 地址时跳过这一步。
2. 打开 `<BETTER_AUTH_URL>/setup`，用 `SETUP_TOKEN` 创建首个管理员，然后从 Worker 变量中删除 `SETUP_TOKEN`。
3. 按[安全与运维](#安全与运维)添加速率限制规则。
4. 根据你的实际情况检查隐私政策与服务条款页面的中英文版本。

### 升级

拉取新版本，然后运行 `bun install` 和 `bun run deploy`。如果使用 Workers Builds 部署，请把部署命令设为 `bun run deploy`，这样才会同时执行迁移。

## 配置

以下各项设为 Worker 的变量或 Secret 均可，完整列表见 [`.dev.vars.example`](./.dev.vars.example)。

| 名称                                       | 必填     | 用途                                                                          |
| ------------------------------------------ | -------- | ----------------------------------------------------------------------------- |
| `BETTER_AUTH_URL`                          | 是       | Easy Auth 对外基础 URL                                                        |
| `BETTER_AUTH_SECRET`                       | 是       | 签名密钥，至少 32 个随机字符                                                  |
| `RESEND_API_KEY`                           | 是       | Resend API 凭据                                                               |
| `EMAIL_FROM`                               | 是       | 完整且已验证的发件身份，例如 `Easy Auth <auth@example.com>`                   |
| `TURNSTILE_SITE_KEY`                       | 是       | Turnstile Widget 的 Site Key；构建变量 `VITE_TURNSTILE_SITE_KEY` 仍可作为后备 |
| `TURNSTILE_SECRET_KEY`                     | 是       | Turnstile 服务端验证密钥                                                      |
| `SETUP_TOKEN`                              | 初始化时 | 至少 32 个字符；在管理员产生之前启用 `/setup`                                 |
| `REGISTRATION`                             | 否       | `open`（默认）或 `closed`；关闭注册不影响已有账户                             |
| `OPERATOR_NAME`、`OPERATOR_CONTACT`        | 否       | 法律页面显示的运营者；联系方式可以是邮箱或 HTTPS 地址                         |
| `GITHUB_CLIENT_ID`、`GITHUB_CLIENT_SECRET` | 否       | 两项都设置后提供 GitHub 登录                                                  |
| `GOOGLE_CLIENT_ID`、`GOOGLE_CLIENT_SECRET` | 否       | 两项都设置后提供 Google 登录                                                  |

在你启用的外部身份提供方登记以下回调地址：

- GitHub：`<BETTER_AUTH_URL>/api/auth/callback/github`
- Google：`<BETTER_AUTH_URL>/api/auth/callback/google`

停用某个提供方之前，请确认没有账户只依赖它：以它为唯一登录方式的账户将无法登录，直到通过密码重置设置密码。

## 退出通知

账户退出 Easy Auth 时，Web 应用可以同时结束自己的登录状态。在 **Admin → Clients** 中为应用填写 **Sign-out notification URL**，必须是公网 HTTPS 地址。Easy Auth 遵循 [OpenID Connect Back-Channel Logout 1.0](https://openid.net/specs/openid-connect-backchannel-1_0.html)，在下列情况发送 `POST` 请求，表单字段名为 `logout_token`：

- 账户使用过该应用的会话结束：退出、终止会话、封禁、密码重置、启停双重验证；
- 账户失去该应用的访问权限：撤销应用授权，或不再属于访问名单。

应用需要：

1. 用 `<BETTER_AUTH_URL>/api/auth/jwks` 验证 JWT 签名。
2. 确认 `iss` 为 `<BETTER_AUTH_URL>/api/auth`，`aud` 为自己的 Client ID，`iat` 是近期时间，且未超过 `exp`。
3. 确认 `events` 包含 `http://schemas.openid.net/event/backchannel-logout`，没有 `nonce`，并且没有处理过这个 `jti`。
4. 结束 ID Token 中 `sid` 相同的本地登录；没有 `sid` 时，结束 `sub` 对应账户的全部本地登录。
5. 在 5 秒内返回 `200` 或 `204`。

每条通知只发送一次，失败只记录在 Worker 日志中，因此应用自己的登录状态仍应设有效期。会话自然过期不发送通知。Workers Free 每次调用最多发出 50 个外部请求，所以限定应用的访问范围时，一次最多通知 40 个账户。

## 本地开发

```bash
bun install
cp .dev.vars.example .dev.vars   # 填写各项值；文件中列有 Turnstile 测试密钥
bun run db:migrate:local
bun run dev
```

在 `http://localhost:3000/setup` 创建首个管理员。如果要提升已有账户，请在 D1 中设置角色：

```bash
bunx wrangler d1 execute DB --local --command "UPDATE user SET role = 'admin' WHERE email = 'admin@example.com'"
```

## 安全与运维

- 在首次登记 Passkey 前确定稳定的 `BETTER_AUTH_URL`。Passkey 绑定该 URL 的 hostname 和 origin；更换域名后，旧 Passkey 将不可用。
- D1 限流只覆盖会修改状态的请求和 Passkey 登录选项。为避免其他 `GET` 请求被刷量而耗尽 Free Tier 额度，请为 `/api/auth/*` 添加一条 Cloudflare WAF 速率限制规则，例如每个 IP 每 10 秒 50 次请求。
- 双重验证恢复是仅限授权运维人员执行的流程；参见 [`docs/two-factor-recovery.md`](./docs/two-factor-recovery.md)。
