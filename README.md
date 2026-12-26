# Texture Atlas 500

> 可实时预览的全球网站纹理与视觉灵感图谱 —— 500 个参考条目，77 种程序化纹理配方，全部可在浏览器里直接看、直接拆、直接带走。

**在线访问：** [https://wulinjun007.github.io/texture-atlas/](https://wulinjun007.github.io/texture-atlas/)

![Texture Atlas 500 预览](assets/og.jpg)

## 这次升级做了什么

原版是一份 500 条纯文字链接清单；现在它变成了一个**可视化纹理图谱**：

- **500 张专属纹理缩略图**：每个条目都有自己的 16:10 纹理切片（预渲染为 WebP），不再是千篇一律的文字卡片。
- **77 种实时 Canvas 纹理配方 / 9 个视觉族**：材质、印刷、光学、数字、构成、字体、界面、艺术、空间；从纸张颗粒、孔版印刷、液态金属、玻璃拟态到故障艺术、动态字体、Bento 网格、任务控制台等。
- **主视觉实时样本**：Hero 区域直接运行 Canvas 动画，底部 5 个缩略图可一键切换（液态金属 / 玻璃拟态 / 孔版印刷 / 水下焦散 / 烫金全息箔）。
- **点击速览弹层**：点击任意卡片即可打开：
  - 实时动画纹理（可暂停 / 播放，可「重新编排」换一组构图）；
  - 视觉配方拆解与标签；
  - 5 色色板（点击单个色块即可复制十六进制色值）；
  - 可直接复制的 CSS 速写；
  - 直达原站 / 打开检索入口的按钮、复制分享链接；
  - 键盘 `←` `→` 切换条目、`Esc` 关闭，支持 `#ref=023` 深链分享。
- **真正好用的检索**：关键词搜索（支持多词）、分类下拉、入口类型分段（全部 / 直达网站 204 / 风格检索 296）、视觉族筛选 chips、随机漫游、每次加载 24 条。
- **为视觉族定制的布局变化**：高频复用的配方（衬线编辑、瑞士平面、动态字体、目录界面、Bento、拟物 UI、档案扫描、蓝图、任务控制台、玻璃拟态、凸版印刷、拼贴、微交互等）内置多种版式变体，避免同质化。
- **零运行时依赖**：纯静态 HTML + CSS + 原生 JavaScript + Canvas 2D；无 CDN、无框架、无外部字体请求，可离线打开。
- **响应式与可访问性**：桌面 / 平板 / 手机完整适配；键盘操作、焦点管理、`prefers-reduced-motion` 降级。

## 数据口径

| 维度 | 数量 |
| --- | --- |
| 参考条目 | 500 |
| 直达网站 | 204 |
| 风格检索入口 | 296 |
| 视觉族 | 9 |
| 纹理配方 | 77 |

- **直达网站（204）**：可直接访问的设计画廊、素材库、工具与工作室网站。
- **风格检索入口（296）**：针对具体纹理 / 风格的定向检索入口，用于在 Awwwards、Behance、Dribbble、Pinterest 等平台继续发现单个作品；在卡片与弹层中均明确标注为「风格检索」，不伪装成独立网站。
- **关于预览**：所有缩略图与实时动效均由本站程序化绘制（Canvas 2D），是对条目视觉气质的解读与再创作，**不是目标网站的截图**。点击「访问网站 / 打开检索入口」查看原站真实设计；链接有效性、授权与商业使用条件请以原站为准。

## 目录结构

```text
.
├── index.html                  # 页面结构
├── favicon.svg
├── assets/
│   ├── styles.css              # 全部样式（深色画廊 / 弹层 / 响应式）
│   ├── themes.js               # 77 个纹理主题目录（标签、色板、配方说明、CSS 速写）
│   ├── texture-engine.js       # Canvas 2D 纹理引擎（16 类渲染器 / 多种版式变体）
│   ├── data.js                 # 自动生成的 500 条 enriched 数据
│   ├── app.js                  # 筛选、搜索、Hero、速览弹层、实时循环
│   ├── og.jpg                  # 社交分享图
│   └── thumbs/                 # 预渲染的 500 张 WebP 纹理缩略图（001.webp … 500.webp）
├── data/
│   ├── entries.json            # 原始 500 条数据（name / url / cat / desc / kind）
│   ├── enriched.json           # 映射后的数据（主题、种子、视觉族、标签）
│   └── original.html           # 优化前的原始单文件页面快照
└── scripts/
    ├── enrich.mjs              # 为每个条目匹配纹理配方 + 生成 assets/data.js
    ├── render.html             # 缩略图渲染沙箱页面
    └── render-thumbs.mjs       # Playwright 批量导出 500 张 WebP
```

## 本地运行

无需构建即可直接打开页面，或起一个本地静态服务器（推荐）：

```bash
python3 -m http.server 8765
# 打开 http://127.0.0.1:8765/
```

也可以直接双击 `index.html`（`file://` 下页面与速览功能同样可用）。

## 重新生成数据与缩略图

需要 Node.js 18+。

```bash
npm install
npx playwright install chromium

npm run build:data     # 重新按规则映射主题 → assets/data.js + data/enriched.json
npm run build:thumbs   # 用 Playwright 重新渲染 500 张 WebP（约 10–15 秒）
# 或一次执行：npm run build
```

- 主题配色、配方说明与 CSS 速写在 `assets/themes.js` 中维护。
- 条目 → 主题的映射规则（关键词规则 + 204 个直达网站的人工覆盖）在 `scripts/enrich.mjs` 中维护。
- 想调整某个条目的预览观感：改 `scripts/enrich.mjs` 里的主题映射，或改 `assets/texture-engine.js` 中对应的渲染器，然后重新渲染缩略图。

## 部署

站点为纯静态文件，已通过 **GitHub Pages** 从 `main` 分支根目录直接发布：

- 仓库：<https://github.com/wulinjun007/texture-atlas>
- 站点：<https://wulinjun007.github.io/texture-atlas/>

更新代码后推送到 `main` 分支即可自动重新发布。

## 技术说明

- **纹理引擎**：`window.TextureEngine.draw(canvas, entry, { time, labels })`，固定 640×400 逻辑画布，所有元素由种子确定；同一配方在不同条目间会进行色相偏移与版式变化，缩略图与实时动画共用同一套代码。
- **缩略图**：`scripts/render-thumbs.mjs` 通过 Playwright 在 Chromium 中渲染并调用 `canvas.toDataURL('image/webp', 0.82)` 导出，总计约 22 MB。
- **无障碍 / 动效偏好**：系统开启「减少动态效果」时，页面不启动实时循环，仅渲染静态帧；所有交互控件保留键盘可达性与可见焦点。

## 说明

本项目为视觉研究与灵感索引，所有条目名称、链接与描述仅作学习研究之用；预览纹理为本项目原创程序化绘制。访问原站内容时请遵守对应站点的条款与授权。
