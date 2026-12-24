# 数迹 · 福彩 3D 研究室

查看开奖走势、手绘斜线、比较历史回测，并核对开奖前保存的五组模拟号码。回测数据用于研究，历史表现不能保证未来命中。

## 本机启动

使用 Python 3.10 或更高版本，无需额外安装 Python 包。

1. 在项目目录运行 `python access.py`，按提示设置本机用户名和密码。
2. 在 Windows 上双击 `start.cmd`，或运行 `python -B server.py --open`。
3. 打开 [本机网站](http://127.0.0.1:9315/)，输入上一步设置的账号。服务只侦听本机回环地址。
4. 保持服务运行。需要开机启动时，将任务计划程序指向本目录的 `server.py`。

本地登录配置保存在 `credentials.json` 里，包含随机盐、密码验证值和供本机报告使用的访问密钥。请限制文件访问权限，勿上传该文件。重新运行 `python access.py` 后重启服务可以更换密码。会话有效期为 12 小时，退出登录会立即撤销当前会话。

运行 `python -B report.py` 可以在本机读取最近的核对记录，加 `--sync` 手动更新，加 `--full` 读取全部记录。本地个人核对记录在 `tracking.json` 中。两个私有配置文件均被 Git 忽略。

## 开奖与存档

每天北京时间 21:30 开始检查[中国福彩网](https://www.cwl.gov.cn/ygkj/wqkjgg/fc3d/)的 3D 公告，延迟或缺期时查询[东方财富历史数据](https://caipiao.eastmoney.com/pub/Result/History/fc3d?page=1)。检查日期、期号、号码格式与连续性，拒绝未来期次和倒退的数据。开奖延迟时，本机服务每 10 分钟重试一次，跨日后每小时重试。服务恢复时会检查遗漏。

七格凑 9 的右上斜线止于数根列。筛选后取三期均值中至少有一个数字的号码，按近 15 期同位置频次排序，同分先取小号。每期只保存一次，核对时要求三个位置完全一致。没有提前存档的期次不会事后生成预测。

## 托管版

使用 Node.js 22 或以上运行 `node build.mjs`。构建文件为 `dist/server/index.js`，包含界面、公开开奖基础数据与 Worker 服务端代码。运行 `npm test` 核对 JS 与 Python 的预测、抓取、重试、存档及登录行为。构建无需安装依赖。

托管环境需提供以下绑定。

- `BUCKET` 为独立的 R2 存储，保存新增开奖、核对记录和会话。再次发布时保留此绑定。
- `LOGIN_CONFIG` 为服务端密文配置，包含用户名、随机盐、迭代次数和 PBKDF2-SHA256 验证值。可用 `python -c "import access,json,getpass; print(json.dumps(access.new_account(input('Username: '), getpass.getpass(), 100000)))"` 在私有终端生成，仅存入托管平台的秘密变量。
- `FIRST_LOG` 为可选的首次导入记录。只在存储为空时读取，格式与本机 `tracking.json` 一致。此后本机与托管版独立抓取与存档。浏览器中的手绘线条保存在当前设备。

站点登录页对外开放，应用数据和手动同步需登录。请求头 `X-Shuji-Job: daily` 仅为任务标记。任务接口仅允许到期检查，无法提交自定义号码或读取五组存档。原站的 `mainland` 字段记录国内版最近的定时检查结果。

## 每晚自动同步

[GitHub Actions](https://github.com/Hazellinhyy/fafuli/actions/workflows/draw-sync.yml) 每天北京时间 21:30 运行 [scheduled_sync.py](scheduled_sync.py)，22:47 再补查一次。本机可以关机，手机无需打开页面。同步不使用 AI，聊天日报单独读取本机存档。同步任务只读仓库，代码和日志都不需要登录密码或国内站密钥。

1. 脚本向原站发起空请求 `POST /jobs/sync`。两个站各自抓取和验证数据、核对事先存档的号码，并生成下一期五组。双方都到达应查日期、期号相同且无错误时结束。
2. 如果开奖延迟、请求失败或两站期号不同，主任务约每 10 分钟再查一次，最多重试 6 次。仍未确认会显示运行失败。22:47 的任务独立触发一次检查，即使主任务漏跑也能补查。两站到期前重跑不会覆盖历史记录。修改工作流或定时脚本并推送到主分支也会触发一次验证。
3. [同步周报](sync-history.md) 每七天发布一次，展示公开期号、运行时间、检查结果和运行链接。只有生成周报的独立任务申请写入权限，只提交这份文件。若发布失败，下次运行自动重试。周报的提交不会触发新一轮同步。
4. [GitHub 的定时运行规则](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule) 允许排队延迟，公开仓库连续 60 天无活动会停用定时工作流。周报会持续更新默认分支，无需用户登录或手动提交。如果工作流被人为禁用或平台长期拒绝写入，定时运行仍可能中断。国内站另有已登录页面的到期补查功能。

## Creght 国内版

国内版使用项目自带的访客账号系统，手机用户登录后直接访问国内云函数。正式站没有开放注册入口。云函数还会将当前登录用户的 ID 与服务端的 `SHUJI_USER_ID` 比较。历史存档放在独立的 `shuji` 表中，私有记录不会进入前端代码。

1. 用 `node creght/build.mjs` 生成国内版源码。将 `dist/creght/public/research.js` 通过 Creght 上传到项目资源库，保留返回的文件 URL。
2. 在独立目录拉取 Creght 项目，用 `node creght/build.mjs <拉取目录> <资源URL>` 生成页面和云函数。脚本会写入对应文件，已有工程请先核对差异并备份。通过 Creght CLI 执行 diff、push，检查预览站再发布。
3. 首次上线时，配置平台用户及 `SHUJI_USER_ID`，按 `platform/table/shuji.json` 建表并仅导入一条起始记录。以本机 tracking.json 的内容为基础添加 extra 空数组和 revision 数字 0。再次部署保留已有表。
4. 在两个托管环境的秘密变量中设置同一个随机值 `SHUJI_TRIGGER`，在原站将 `SHUJI_CN_ORIGIN` 配为国内站 HTTPS 源地址。触发时原站只发送空请求体与服务端校验头。国内云函数独立查开奖、计算并存档，手机无需访问原站。停用原站前须先迁移脚本中的定时入口。
