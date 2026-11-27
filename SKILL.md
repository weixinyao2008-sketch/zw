---
name: product-studio
description: >-
  Use this skill when the user asks to process raw e-commerce product photos into a complete listing asset package (原图识别与视觉DNA反推、5张方形主图、5张3:4竖版主图、8张详情含固定第2张商品信息卡、单色SKU三段式图、3:4与9:16双比例展示视频、Accio Work上架交接ZIP包), or to selectively regenerate/composite individual product images using the Antigravity Product Studio workflow.
---

# 商品工坊（Product Studio · Antigravity 版）

本 Skill 封装了 `H:\电商产品图片生成工作流-Antigravity` 的完整电商素材生产流水线，与桌面端「商品工坊-Antigravity版」共享同一套商品目录、图包格式与本地排版/导出引擎，两头完全互通。

> [!CAUTION]
> **严格红线**：绝对不要修改、测试、语法检查或重启原版 Codex 程序（`H:\电商产品图片生成工作流`）。本 Skill 所有读写、脚本执行与输出均限定在 `H:\电商产品图片生成工作流-Antigravity` 及用户指定原图目录内。

---

## 第一步：每次任务前必须先让用户选渠道（强制）

在执行原图识别、整套生图、按张重生或 AI 视频之前，**必须先用 `ask_question` 询问用户本次走哪个渠道**，严禁替用户默认决定：

1. **Gemini · 网页版（Chrome 扩展端口 `49174`）**
   - 参考图规则：**前 4 张多款合拍原图 + 随机 1 张单色 SKU 身份图 = 共 5 张**
   - 需确保专用 Chrome（桌面快捷方式 `Gemini专用生图浏览器`）已登录 Gemini 且扩展连接端口 `49174`。
2. **Antigravity · 内置生图（当前会话直接逐张串行生成 / 或 `agy` CLI 派单）**
   - 参考图规则：**前 2 张多款合拍原图 + 随机 1 张单色 SKU 身份图 = 共 3 张**（适配内置生图 `maxItems: 3` 上限）
   - 必须严格逐张串行调用 `image-generator`（同一回合最多 1 次）。
3. **仅准备任务包 / 手动生图导回**
   - 只生成标准任务目录、提示词与参考图副本，由用户手动发图或拷贝到桌面端会话。

同时确认缺失的必要前提（如尚未提供）：
- 原图文件夹路径（或已有商品目录 `H:\电商产品图片生成工作流-Antigravity\products\原图导入\PHOTO-...`）
- 目标平台（`taobao` / `tmall` / `pdd` / `douyin` / `jd` / `1688`）与视觉风格（如奶油窗光、暖光花房等）
- **实物规格**（`带宽`、`每卷长度`、`售卖单位`——绝不由 AI 猜测）

---

## 标准执行流程（使用内置 CLI 助手）

所有本地命令均通过随本 Skill 附带的 [studio-cli.mjs](./scripts/studio-cli.mjs) 执行，运行时使用工坊内置 Node：

```powershell
$node = (Get-ChildItem -Path "H:\电商产品图片生成工作流-Antigravity\.runtime" -Filter "node.exe" -Recurse | Select-Object -First 1).FullName
$cli  = "H:\电商产品图片生成工作流-Antigravity\skills\product-studio\scripts\studio-cli.mjs"
```

### 1. 导入原图 & 补填实物规格
```powershell
& $node $cli import "<原图目录>" taobao
& $node $cli save-specs "<商品目录>" '{"properties":{"带宽":"2.5cm","每卷长度":"22米","售卖单位":"卷"},"visual_style":"warm-floral-studio"}'
```

### 2. 原图识别 + 自动反推「商品视觉 DNA & 定制分镜」
- **走 Antigravity 当前会话**：用 `read_file` 逐张查看 `<商品目录>\原图\*`，整理 JSON（含 `title`, `product_type`, `visible_features`, `colors`, `images`, `scenes`, `visual_prompt_dna`, `shot_prompts`），写入临时 JSON 后执行：
  ```powershell
  & $node $cli save-analysis "<商品目录>" "<analysis.json路径>"
  ```
- **走 Gemini 网页版**：准备 `analyze` 任务并交由 Gemini 后台执行器跑完后自动回填（见 `references/workflow-rules.md`）。
- 识别完成后，向用户简要展示反推出来的 **`visual_prompt_dna`（商品视觉 DNA）**，确认无误再进入生图。

### 3. 规划提示词 & 生成图片
```powershell
# 预览融合后的提示词方案（gemini-web 自动用 4+1 随机 SKU；antigravity 自动用 2+1 随机 SKU）
& $node $cli plan "<商品目录>" <gemini-web|antigravity>

# 准备标准任务目录（generate / regenerate）
& $node $cli prepare-job "<商品目录>" <gemini-web|antigravity> generate
```
- 若用户选 **Gemini 网页版**：通过 `gemini-worker.mjs` 在后台驱动 Chrome 扩展（`127.0.0.1:49174`）逐张生图，**不自动重试未知发送/下载断点**。
- 若用户选 **Antigravity 内置生图**：按准备好的 `request.json` 和 `sku-request.json`，**严格逐张串行**调用 `image-generator` 生成到 `raw/<id>.png`，全部完成后写 `result.json`。
- **局部按张重做**：支持「自定义修改」、「修复圆点/印花（`pattern-fidelity`）」、「原图原位 AI 换景融图（`ai-scene-composite`，锁死原图商品本体只换背景光影）」以及「原图保真替换·仅详情」。

### 4. 回收排版成真 `.jpg` 图包（5+5+8+SKU）
```powershell
& $node $cli collect "<商品目录>" "<任务目录>"
```
自动完成：5 张方形主图（1440×1440，第 5 张纯白底）+ 5 张 3:4 主图（1440×1920）+ 8 张详情（第 2 张固定本地排版商品信息卡）+ 全部独立三段式 SKU 图，全部为真正 JPEG 编码 `.jpg`。

### 5. 制作双比例展示视频（3:4 + 9:16）
询问或按用户选择执行：
```powershell
# 本地 15 秒原创配乐剪辑（默认同时输出 3:4 与 9:16）
& $node $cli video "<输出图包目录>" local

# Gemini 网页版 Veo 双片段拼接（默认同时输出 3:4 与 9:16，锁死商品静止只动镜头）
& $node $cli video "<输出图包目录>" gemini
```

### 6. 导出 Accio Work 上架交接包
```powershell
& $node $cli export "<商品目录>" "<输出图包目录>"
```
导出为 `prepared/unsubmitted` 状态交接目录（含完整 ZIP、`task.json` 与上架说明），不自动启动外部客户端或抢焦点。

---

## 详细规范参考
完整质量红线、视觉 DNA 要求、参考图预算、静音后台执行约定见 [workflow-rules.md](./references/workflow-rules.md)。
