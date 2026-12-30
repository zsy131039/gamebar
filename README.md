# 同桌岛

[同桌岛主菜单](https://zsy131039.github.io/gamebar/) 提供《海湾藏猫猫》《地下封锁》和十张四席桌，支持五子棋、围棋、中国象棋和斗地主。未登录时转入[登录与注册](https://zsy131039.github.io/gamebar/login)，每次注册和手动登录都要输入邀请码，成功后直接返回主菜单。Pages 构建同时写入 login/index.html，直接打开或刷新均可。客户端由 GitHub Pages 提供，Render 只运行一个 Colyseus 服务。Supabase Auth 负责邮箱密码，PostgreSQL 保存所有长期数据。当前目录可独立运行本地测试，无需真实账号、项目地址或密钥。

## 本机四人试玩

在 Windows 文件夹内双击 `demo.cmd` 即可启动，无需先打开终端。启动器优先使用本机已有的 Codex Node 运行时，找不到时再尝试系统 Node。已配置 Node 和 pnpm 的环境也可以运行 `pnpm demo`。需要已安装依赖和 Chrome。等四个临时账号依次进入主菜单。选海湾藏猫猫，开局前进入同一间房即可联机。可以用一个窗口进入地下封锁并开始探索，其他窗口中途加入。也可以各自在桌游大厅开桌、入座或观战。也可以只用一个窗口选择围棋 AI。关闭全部试玩窗口后，临时数据随进程释放。请勿在试玩窗口输入真实密码。此入口仅供本机测试，不需要云端配置，不包含保活任务。

## 先在本地验证

使用 Node.js 24.14 或以上的 24.x 和 pnpm 11.25.0。在本目录打开 PowerShell。

```powershell
pnpm install --frozen-lockfile
pnpm check
pnpm test
pnpm build
node tests/browser.ts
node tests/browser.ts --bay
node tests/browser.ts --events
node tests/browser.ts --front
```

- 已安装依赖时可以直接从检查开始。类型检查覆盖前端、共享协议、服务端和测试。生产前端输出到 `client/dist`，支持仓库子路径。
- `pnpm test` 用 PGlite 的临时 PostgreSQL 数据库模拟 `auth.users`、角色和 `auth.uid()`，按文件名顺序执行全部迁移。另用临时证书启动只绑定回环地址的 HTTPS/WSS 服务，实测多客户端、满员、重连和对局。满员用例会有预期的 409 日志。
- `node tests/browser.ts` 需要本机已安装 Chrome。Playwright 在独立浏览器上下文中模拟 Auth 响应，实际连接本机 Colyseus 和临时数据库。生成的桌面与手机截图在 `.test-output/`。测试结束关闭服务，不访问真实平台，不运行保活。
- `pnpm dev` 预览登录页。没有联机配置时只显示同机试玩，可轮流操作或下围棋挑战 AI，不开放账号登录。需要联调时，在确认后将客户端公开参数放入 `client/.env.local`，让它连接已部署的 WSS 服务。生产服务用 `node server/src/index.ts`，本地调试服务用 `pnpm start` 读取根目录 `.env`，需由受信任的 TLS 反向代理提供 HTTPS/WSS。请勿改成明文连接。
- 没有本地数据库文件、密码表或游客登录后门。测试替身位于 `tests/`，不会随 Pages 构建发布。根目录和客户端的 `.env.example` 只有字段名和默认人数。

## 代码入口

| 目录 | 负责内容 |
| --- | --- |
| `shared/src/protocol.ts` | 公共消息类型、桌数、席位、时限、信誉准入 |
| `client/src/` | 登录、重连、大厅、游戏界面、好友、商店、设置、排行榜与记录 |
| `server/src/network.ts`、`hall.ts` | Colyseus 身份、统一在线人数、十张逻辑桌、断线保座、结算 |
| `server/src/games/` | 服务器裁判、发牌与按席位可见性、围棋引擎适配 |
| `server/src/store.ts` | 参数化 SQL 查询和写入 |
| `supabase/migrations/` | 分表、外键、RLS、注册触发器、结算、人工核实、商店、好友与账号视图 |
| `.github/workflows/`、`render.yaml` | Pages 发布、远端健康检查、单服务配置模板 |

## 海湾藏猫猫

- 共有两个房间，每间容纳 1–8 人。入房和房主开局时都需达到 30 信誉分。单人由巡岛员寻找，多人随机选择一位寻找者。开局后不接待新玩家。
- 点击地面自动绕路，或用 WASD 和触屏摇杆。准备期 30 秒，寻找者原地等待，收不到躲藏者坐标。搜寻期 270 秒，靠近约 1.9 米且无遮挡自动抓人。被抓后跟随寻找者观战，留场至结算。T 打开房间聊天，Tab 查看玩家。
- 全部被抓则寻找方胜，超时则躲藏方胜。完成 +10 积分、+3 信誉，多人胜方另得 5 积分。主动离开或断线超过 90 秒计退出。寻找者或最后一个未被抓的躲藏者退出，其余玩家只得完成奖励。
- `shared/src/bay.ts` 定义格子和时限，`server/src/bay.ts` 以 10 Hz 同步可见的角色坐标。地图建模和第三人称插值分别在 `client/src/coast.ts` 和 `seaside.ts`。房间结束自动复用。用 `node tests/browser.ts --bay` 验证两端联机、聊天、重连、结算和单人复用。

## 地下封锁

- 房主可以独自开始，最多四人。可中途加入，按房主开局时间计分。三枚保险丝分别在西北、东北和西南，配电箱在北侧，出口在东南。手机左摇杆移动，滑动画面转向，按互动、手电或震退枪。电脑用 WASD 移动，拖动转向，E 互动，左键开枪，右键开关手电，T 房间聊天，Tab 玩家列表。每局由服务器选择随机种子，添加 15 处障碍与 7 扇双向捷径门。贴近门按互动可为所有队员开门。震退枪在近距离自动命中没有墙遮挡的怪物，充能需 4.3 秒。
- 含频繁突脸和突发音效。可在进入前或游戏内调节音量、减弱惊吓和选择画质。低、中、高分别限制渲染像素及帧率，账号低配模式优先。移动与碰撞由服务器裁定，位置用百分之一格精度的短整数数组以 10 Hz 同步。客户端使用 WebGL 2 渲染，关闭小地图，依靠手电筒、路牌和朝向寻找目标。
- 前两次被抓返回安全区，第三次死亡结算失败，可继续观战或离开，不能重新加入同一局。全部存活玩家到达出口才通关。15 分钟内 30 分，每超出完整一分钟少 1 分，最低 2 分，信誉 +3。死亡或房间到达两小时上限给 2 分，信誉不变，清零连续退出次数。中途加入者乘以 0.8 后四舍五入。主动离开未完成的探索、单人无操作 180 秒被移出、断线保留 90 秒到期均按退出处理。单人开局不触发人数不足倒计时。
- `shared/src/lockdown.ts` 定义地图与寻路，`server/src/lockdown.ts` 处理房间，`client/src/models.ts` 包含怪物和动物角色。人物和服装由 `client/src/figure.ts` 按账号外观组装。
- `node tests/browser.ts --horror` 单独检查电脑和手机两人联机。可通过 `node tests/pages.ts` 验证构建后的登录子路径和同机试玩。

## 桌游规则

- 首位入座者选玩法并成为房主，玩家到齐后点开始。棋类两人对战、两人观战，围棋可用白方 AI 占一个对战席。斗地主三人对战、一人观战。观众只收到公开信息，底牌叫分后才公开。对局结束可以再来一局，玩家全部离开后空桌可以重新选玩法。
- 五子棋为 15 路自由规则。围棋为 9 路中国数子法，白方加 3.5，禁止自杀和重复全局局面。**双方要先提净死子**，连续两次停手后按现有盘面数子，无自动死活裁判。象棋有蹩马腿、塞象眼、将帅照面、将死、困毙和长将判定。单方长将判负，其他三次重复按和棋处理，未实现赛事级复杂长捉裁决。斗地主使用 54 张牌，无癞子，1–3 分叫分，全员不叫则重新发牌。炸弹、火箭影响出牌大小，不改变已确认的统一积分规则。
- 每局由服务端计时 3600 秒，超时和棋。登录后同一账号只能占一个连接名额。页面用 `sessionStorage` 保存账号编号、roomId、tableId、sessionId 和轮换重连令牌。指数退避，掉线保座 90 秒，期间占用名额。刷新请保留原标签页。观战和等候时离开不记退出。
- 真人完成 +10，胜方额外 +5。AI 对局只给完成奖励。玩家主动退出或重连过期会立即结束该局，退出者 0 分，其余真人 +10。观众不参与结算。消费只改变可用余额，榜单按累计获得积分显示前 50 名。最近记录显示 20 场。
- 信誉分初始 90，范围 0–120。完成 +3 并重置连续退出计数。连续前 3 场退出不扣，从第 4 场开始每场扣 10。举报只允许同局玩家在记录中提交，人工核实后前两次警告，之后每次核实将分数降至最多 30，低于 30 不回升。同局同一被举报人只处罚一次。每次真实变动都有明细。
- 购买、装备、个人资料、好友关系及成就均写入 Supabase。首次完成、首胜、完成十局、信誉满分可解锁对应徽章。定价以 `shop_items` 为准，扣款与入库在同一笔事务内完成。操作提示音可开关，音乐开关保存个人偏好，本阶段未附背景音乐。
- 结算调用单个 PostgreSQL 事务，用对局 UUID 去重。临时数据库故障时桌子暂停并重试，提交后才可再开局。断线恢复依赖原 Render 进程仍在运行。重启时未完成的牌局和尚未提交的重试任务可能丢失，已提交的长期数据保留。

## 人物与衣柜

- 在商店的角色栏选星遥或屿川，点击「使用角色」。两款人物自带基础上衣、裤装和白袜。切换角色保留衣柜，账号性别独立设置。
- 选择单品免费试穿，左右拖动旋转，点「近看」查看五官和配饰。购买一次可供两款人物穿。套装替换上衣和裤装。头饰可与入耳式耳机搭配。选中已穿单品，点「脱下」恢复基础穿搭。
- 首发价格为五官 20–95、上衣 60–160、裤装 60–140、鞋履 0–110、配饰 70–150、套装 360–480 积分。修改价格请更新数据库。服装上限为 600 积分。
- `client/src/miniature.ts` 加载两档压缩模型。屿川使用 M01，星遥使用 F02。按原图保留头部、基础穿搭及眨眼。换装时衣服和四肢使用同一套关节，避免混用两套骨架。点「试走」后可拖转人物，查看动作中的穿搭。保留旧装备编号，`island-rig.ts` 和 `tailor.ts` 负责穿搭及关节形变。模型加载失败时使用内置人物。`finery.ts` 生成分层头饰、耳机和吊坠。`fabric.ts` 和 `pleats.ts` 模拟布料惯性、裙褶回弹和腿部碰撞，琉璃胸针和沧澜系列纱带在高画质显示折射。

## 玩家管理

完成授权的管理账号可在「设置」右侧进入「管理」。管理权限由私有表绑定 Supabase Auth 用户编号。昵称、客户端参数及个人元数据均无法授予权限。管理员使用账号名、密码和原邀请码登录，密码在「设置」中修改。

- 在玩家列表搜索用户名，选择管理玩家，可按分钟、小时或天设置封禁、禁言，也可提前解除。时间按北京时间显示。封禁会中断对局，禁言覆盖大厅与房间聊天。
- 修改积分会设置余额，保留累计排名成绩。信誉分可设为 0–120。警告最多两次。核实或驳回举报需要填写原因，核实沿用已有的警告、扣分和事件去重规则。
- 处理结果写入私有审计表 `gamebar_private.admin_log`。可用 `node tests/browser.ts --admin` 在本地临时库验证权限、余额修改、对局中封禁、刷新和解封。

## 活动与兑换

- 登录后点退出登录左侧的「活动」。管理员也可以通过「管理 → 活动管理」进入。新建活动时填写名称、时间和奖品，配置 1–8 个任务。编辑时取消「按指定时间开放」即可下架，已发奖记录保留。
- 时间统一按北京时间填写和显示，开始时刻包含在内，结束时刻不包含在内。留空结束时间可长期开放。预告卡上只显示标题、开始时间和倒计时，到点后自动刷新。尚未发布任何任务时，兑换区照常显示。
- 任务支持每日签到、完成对局、胜利或通关、获得对局积分。可选全部游戏或指定一种。签到按北京时间自然日计算，其余按活动期间实际结算的对局统计，退出和观战不计。全部达标后点「领取奖品」。
- 奖品可搭配积分及最多 8 件商店物品。积分计入可用余额，不增加排行榜分数。已拥有的物品不重复发放，也不改变穿搭。每个账号每项活动限领一次，编辑活动不会清除领取记录。领取记录页展示最近 30 次。
- 在「活动 → 新建兑换码」填写或生成兑换码，可设置有效期和总名额。保存前复制完整兑换码，保存后管理员仅能看到末两位。字母不区分大小写，编辑时留空保持原码，换码不会重置名额或领取记录。兑换码独立于登录邀请码。
- `node tests/browser.ts --events` 在两个不同时区的本地浏览器上下文中验证活动管理、预告倒计时、签到、发奖、兑换及战场入口。测试数据只在本次运行内有效。

## 聊天与玩家

主菜单左下角打开大厅聊天。房间内用 T 或聊天按钮，按 Esc 关闭。主菜单以外的联机界面可按 Tab 或点玩家按钮查看当前频道的在线玩家。每条消息最多 200 字，发送间隔至少 1 秒，单个频道在内存保留最近 50 条。房间清空后清除本房聊天，服务重启清除全部聊天。屏蔽只作用于本次登录。

可在玩家菜单直接加好友、举报，或举报具体消息。举报留证只保存相关原文，不保存整段聊天。服务器核对发送人、频道与消息编号。人工核实时同一对局对同一玩家最多处罚一次，非对局按消息编号归并，无消息的举报按被举报人本次在线会话归并。

## 部署顺序

下面是部署说明。请在确认仓库、项目、区域、邮箱策略、权限及环境变量后分步操作。不要将密钥发到聊天、提交到仓库或写进截图。

### 1. Supabase

使用确认过的独立项目。在 SQL Editor 依次执行下列文件，每份只执行一次。已有业务表的项目应先核对同名对象。第一份脚本会为现有 Auth 用户补建本游戏资料。

1. [001_schema.sql](supabase/migrations/001_schema.sql) 创建表、外键、种子、RLS 和自动建档。
2. [002_transactions.sql](supabase/migrations/002_transactions.sql) 创建结算、人工核实、购买、装备、资料与好友函数。
3. [003_account.sql](supabase/migrations/003_account.sql) 创建身份卡片和登录所需的聚合查询。

4. [游戏服务角色](supabase/migrations/20261227115016_gamebar_server_role.sql) 设置最小权限。首次部署时为 gamebar_server 单独启用 LOGIN 并设置随机密码，存入 Render 的数据库连接变量。人工核实函数仅留给管理者。
5. [地下封锁](supabase/migrations/20261227120714_lockdown.sql) 增加画质、音量、减弱惊吓、场次和中途加入计分。

6. [邀请码与游戏会话](supabase/migrations/20261227130145_invite_access.sql) 校验注册票据、激活名额、手动登录和邮箱验证。执行此迁移并配置邀请码后再发布新版服务。
7. [人物和服装](supabase/migrations/20261227230301_wardrobe.sql) 添加通用衣柜，向新旧账号发放两款人物和白色跑鞋，保留当前角色、资料和余额。
8. [聊天与在线举报](supabase/migrations/20261228150247_chat_reports.sql) 为举报增加事件号、频道和消息证据。保留原有的对局举报与管理员核实入口。
9. [海湾藏猫猫](supabase/migrations/20261229115557_bay_rooms.sql) 增加可重试的多人分批结算。新账号默认选屿川，老账号保留已装备的角色和服装。
10. [玩家管理](supabase/migrations/20261229233546_moderation.sql) 增加受保护的管理员身份、处罚和审计记录。新环境需先按正常注册流程激活专用账号，再由库所有者在同一事务中将已核对的用户编号登记到 `gamebar_private.staff` 并将该账号名改为 `admin`。凭据不进入迁移或仓库。
11. [活动与兑换](supabase/migrations/20261230121928_events.sql) 创建活动、任务、签到、领取记录和服务端管理函数。游戏客户端不能直接写表。部署后用管理员账号配置活动与兑换码，迁移本身不发放奖励。
12. [战场结算](supabase/migrations/20261230180623_battle.sql) 扩展对局和活动游戏类型。仅授予服务角色执行战场结算的权限，重试时按对局编号和玩家编号去重。
13. [战场活动任务](supabase/migrations/20261230181123_battle_tasks.sql) 允许管理员为战场设置完成局数、胜场和对局积分任务。

使用 Supabase Auth 邮箱密码登录。本项目经确认关闭强制邮箱确认，设置页保留自愿验证。邮件使用 Supabase Magic Link，将 Site URL 设为完整 Pages 首页地址。请在使用前确认发信范围及配额。如需向团队外的地址发信，参见 [Supabase 的 SMTP 说明](https://supabase.com/docs/guides/auth/auth-smtp)。验证链接只登记邮箱验证结果，无法直接进入游戏。

每次注册和手动登录都要输入同一邀请码。服务器对每个账号只记一次激活，达到 50 个账号后仅允许已激活账号继续登录。刷新令牌、刷新页面和断线恢复不额外计数。邀请码只在服务端私有表中保存摘要，不要放进前端变量或版本库。新环境由管理员用参数化 SQL 写入，参数为邀请码和最大激活数。

```sql
insert into gamebar_private.invites(digest,capacity)
values (sha256(convert_to(upper(trim($1)), 'UTF8')), $2);
select capacity, used, enabled from gamebar_private.invites;
```

注册票据只在签发后五分钟内有效，绑定邮箱和操作类型。登录成功后游戏授权与 Supabase 会话编号绑定。Render 对 Auth 用户和该会话的入场资格进行双重验证。若线上已有待确认的老账号，需经管理员确认后通过 Auth 管理接口单独解除邮件阻塞，首次登录仍要凭邀请码激活。

所有公开业务表启用 RLS。匿名可读总分、成就定义、商品展示。登录用户可以读自己的资料、余额、记录和关系，只能直接改自己的用户名、性别、展示徽章和偏好列。已解锁成就用组合外键校验。服务器以 `auth.getUser` 验证登录令牌，后续用户编号取自连接。私有函数位于 `gamebar_private`，不向 anon 和 authenticated 开放。服务器通过有权限的数据库账号调用。无需 service_role，不要把数据库 URL、私钥或 AI 密钥放到前端。参见 [Supabase API 权限说明](https://supabase.com/docs/guides/api/securing-your-api)。

人工核实请由管理者在可信 SQL Editor 中查询并调用函数，不要直接改状态字段。先查看待审列表。

```sql
select id, match_id, incident, channel, message_id, excerpt, user_id, target, reason, created_at
from public.reports where status='pending' order by created_at;
```

核对证据，替换下面的编号，按真实结果只执行其中一条。函数会锁定记录并写日志，重复调用同一编号不会再次处罚。

```sql
-- select gamebar_private.review('实际举报 UUID'::uuid, true);
-- select gamebar_private.review('实际举报 UUID'::uuid, false);
```

核实后的通知通过数据库会话上的 LISTEN/NOTIFY 到达 Render，再由 WSS 更新在线玩家。重新登录或在记录页刷新也会重读数据库。游戏同步未使用 Supabase Realtime。

### 2. GitHub 仓库与 Render

确认仓库和可见性后，将本目录内容作为仓库根目录，确保 `.github/workflows`、`render.yaml` 和 `pnpm-lock.yaml` 都在根目录对应位置。模板使用 main 分支。全部公开配置缺失时登录页保留同机试玩入口。部分缺失或格式错误时构建失败。配齐全部变量后手动重跑发布工作流，启用联机。

在 Render 关联该仓库，采用 [render.yaml](render.yaml) 的单个 Free Web Service 配置。示例服务名可在创建前调整。区域必须为 **Singapore**，Node 24.x，根目录留空，健康检查路径为 `/health`。模板给出了构建和启动命令。只运行一个实例，内存预算 512 MB，共享 CPU，不挂载磁盘。Render 负责外层 TLS。参见 [Render Blueprint](https://render.com/docs/blueprint-spec) 和 [WebSocket 部署说明](https://render.com/docs/websocket)。

| Render 变量 | 取值 |
| --- | --- |
| SUPABASE_URL | 必填，项目的 HTTPS 地址 |
| SUPABASE_ANON_KEY | 必填，该项目的 anon 或 publishable key |
| DATABASE_URL | 必填，Connect 面板的 Shared Pooler，Session mode，IPv4，5432 |
| MAX_ONLINE | 默认 50，正整数，包含大厅和保留座位 |
| PORT | Render 注入，未提供时使用 10000 |
| NODE_VERSION | 模板固定在本地验证过的 24.24.0 |
| SUPABASE_DB_CA | 可选，数据库证书链需要时填对应 CA 的 PEM 内容，保持 TLS 证书校验 |
| GO_AI_URL、GO_AI_KEY | 可选，仅服务端保存，分别为 HTTPS 引擎地址和 Bearer 密钥 |

从 Connect 核对 Session pooler 主机和项目编号，使用专用游戏角色。示例格式为 `postgresql://gamebar_server.<项目编号>:<编码后的密码>@<实际主机>.pooler.supabase.com:5432/postgres`。密码中的特殊字符须按 URL 编码。服务拒绝直连、6543 事务池和不匹配的项目编号。池上限 4 个连接，其中一个用于核实通知。详见 [Supabase Shared Pooler](https://supabase.com/docs/guides/database/connecting-to-postgres)。

**围棋适配约定**。内置 AI 在 Render 内运行。可选外部服务接收 JSON POST，字段为 `size=9`、`komi=3.5`、`rules="chinese"`、`board`、`moves`、`player`。棋盘按行展开，0 空、1 黑、2 白，坐标从左上角 0 到右下角 80，历史中 -1 表示停一手。响应示例为 `{"at":40}` 或 `{"at":-1}`。自建 KataGo 需要一层实现此协议的 HTTP 包装。超时 3.5 秒、非法着法或未配置时回退到内置 AI。没有调用官方 AlphaGo 服务。

### 3. GitHub Pages

在 Settings → Pages 选择 GitHub Actions。Settings → Secrets and variables → Actions → Variables 中配置下列仓库变量。只有前三项会进入公开前端。

| 变量 | 值 |
| --- | --- |
| VITE_SUPABASE_URL | 与服务端相同的项目 HTTPS 地址 |
| VITE_SUPABASE_ANON_KEY | 同项目公开 anon 或 publishable key |
| VITE_GAME_WSS | `wss://<实际服务名>.onrender.com`，只填域名与协议 |
| RENDER_HEALTH_URL | 仅在确认启动远端定时访问后配置为 `https://<实际服务名>.onrender.com/health` |

[部署工作流](.github/workflows/deploy-pages.yml) 在 main 推送或手动触发时运行测试、检查和构建，仅上传 `client/dist`。Colyseus 使用 HTTPS 申请席位，WSS 收发实时消息。参见 [Pages 自定义工作流](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) 和 [Vite 静态部署](https://vite.dev/guide/static-deploy.html)。

### 4. 远端健康检查

[keep-alive.yml](.github/workflows/keep-alive.yml) 只在 GitHub 托管的 Ubuntu 运行器执行。未配置目标地址时跳过。每小时第 7、19、31、43、55 分钟访问一次，间隔 12 分钟。不要在个人电脑上运行保活脚本。

[Render 免费实例](https://render.com/docs/free) 连续 15 分钟无入站流量后可能休眠，现有 WebSocket 接收的消息也计入流量。冷启动可能需要约一分钟。持续运行会消耗工作区的免费实例小时，定时任务也会消耗 GitHub Actions 额度。请先核对账户配额和平台条款。

[GitHub 定时任务](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule) 仅在默认分支运行，可能延迟或丢失。可选用 [UptimeRobot 免费监控](https://uptimerobot.com/pricing/) 补充服务可用性告警，不必在本机轮询。**保活不能防止重新部署、平台重启或临时盘清空。** 所有已提交的核心数据均保存在 Supabase。

### 5. 上线后验收

1. 用不同浏览器或设备注册两个邮箱，均输入获授权的邀请码。确认未验证邮箱也能登录，并检查新用户信誉 90 和默认装扮，修改资料并在另一台设备复查。
2. 两人加好友，验证拒绝、重新申请、接受和在线状态。关闭好友申请后，从第三个账号搜索应不可添加。
3. 两人下五子棋，第三个账号观战。中途刷新原标签，检查座位不增加。完成后验证胜方 15、另一方 10、观察者 0，前两人信誉各加 3。
4. 用 15 分买角色并装备，检查积分余额、排行榜、头像和重登后的状态。进入围棋 AI 桌，核对完成只加 10 分。
5. 三人斗地主加一人观战，验证叫分、底牌、手牌隔离、过牌和结算。用独立测试账号验证连续退出、人工举报核实和排行榜。避免对正式账号进行处罚测试。
6. 测试实际 Render 冷启动、弱网重连、50 人负载与内存。此类线上验收不能由本机模拟结果替代。

## 多人战场

北京时间 2027 年 1 月 1 日 08:00 按原计划开放。详见[五张战场地图、操作、规则、战力折算与史料](BATTLE.md)。仍由同一个 Render 服务承载，在一间战场内按 8 Hz 广播，浏览器插值渲染低多边形场景。`node tests/browser.ts --front` 用隔离的临时数据库与两个浏览器上下文模拟开放后对战，覆盖投票、五图部署、键鼠与手机摇杆、上岸、开火、复活、结算及房间复用。测试会推进本地对局时钟以缩短等待。
