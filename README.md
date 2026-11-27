# Product Studio Skill (`product-studio`)

电商「商品工坊 · Antigravity 版」Agent Skill，适用于 Antigravity、Claude Code、Codex、Cursor 等支持标准 `SKILL.md` 格式的 AI Agent。

## 功能概览

- **每次开工先选渠道**：强制由用户选择走 **Gemini 网页版（5 图：4 合拍 + 1 随机 SKU）**、**Antigravity 内置生图（3 图：2 合拍 + 1 随机 SKU）** 或 **仅准备任务包**。
- **原图识别 + 自动反推融合**：识别商品标题、卖点、颜色的同时，自动反推 `visual_prompt_dna`（商品视觉 DNA）与 `shot_prompts`（主图 / 竖图 / 详情 / SKU / 视频分镜建议），支持一键开关切换。
- **全套真 `.jpg` 成品**：5 张方形主图（1440×1440，第 5 张纯白底）+ 5 张 3:4 主图（1440×1920）+ 8 张详情（第 2 张固定本地排版商品信息卡）+ 单色三段式 SKU 图。
- **按张精准重做**：支持自定义修改、修复圆点/印花、`ai-scene-composite`（原图原位 AI 换景融图）及原图保真替换。
- **双比例视频与上架交接**：默认输出 `3:4` + `9:16` 双比例展示视频（本地剪辑 / Gemini Veo），并打包 Accio Work 上架交接 ZIP。

## 目录结构

```text
product-studio/
├── SKILL.md                   # 主技能说明与标准执行流程
├── scripts/
│   └── studio-cli.mjs         # 命令行执行助手（可通过 PRODUCT_STUDIO_ROOT 指定工坊目录）
└── references/
    └── workflow-rules.md      # 详细画幅、保真与交付规范
```

## 快速配置

### Antigravity
在 `~/.gemini/config/skills.json` 中注册本技能所在父目录：

```json
{
  "entries": [
    { "path": "你的本地路径/skills" }
  ]
}
```

### Claude Code / Codex / Cursor
将本目录复制或软链接到对应 Agent 的 `skills/product-studio/` 目录即可；如需自定义本机工坊路径，设置环境变量 `PRODUCT_STUDIO_ROOT`。
