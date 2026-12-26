/* Texture Atlas — theme catalog.
   Each entry in the atlas is mapped to one of these visual recipes. */
(function (root) {
  const THEMES = {
    /* ───────────── 01 · PAPER & ARCHIVE ───────────── */
    'paper-grain': {
      label: '纸张颗粒', en: 'Paper Grain', family: '材质', renderer: 'paper', variant: 'grain',
      palette: ['#efe8d8', '#d9cfb8', '#2b2925', '#c8f169', '#b9a88a'],
      note: '暖白纸基 / 短纤维 / 细颗粒压印',
      tags: ['触觉', '纸感', '颗粒'],
      css: 'background-color: #efe8d8;\nbackground-image: url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'160\' height=\'160\'%3E%3Cfilter id=\'n\'%3E%3CfeTurbulence type=\'fractalNoise\' baseFrequency=\'.8\' numOctaves=\'3\'/%3E%3C/filter%3E%3Crect width=\'100%25\' height=\'100%25\' filter=\'url(%23n)\' opacity=\'.14\'/%3E%3C/svg%3E");'
    },
    'recycled-paper': {
      label: '再生纸', en: 'Recycled Paper', family: '材质', renderer: 'paper', variant: 'recycled',
      palette: ['#cbb896', '#a98d64', '#2d2a24', '#e9dfc8', '#6f7d52'],
      note: '牛皮纸色 / 回收纤维斑点 / 自然压纹',
      tags: ['环保', '牛皮纸', '斑点'],
      css: 'background: #cbb896;\nbackground-image: radial-gradient(#2d2a2422 .7px, transparent .8px), radial-gradient(#2d2a2433 .5px, transparent .7px);\nbackground-size: 13px 13px, 21px 21px;'
    },
    'newsprint': {
      label: '报纸印刷', en: 'Newsprint', family: '印刷', renderer: 'paper', variant: 'news',
      palette: ['#e6e1d3', '#1b1b1a', '#8c877a', '#c7472e', '#f7f4ea'],
      note: '灰调新闻纸 / 油墨标题 / 窄栏排版',
      tags: ['油墨', '编辑', '栏目'],
      css: 'background: #e6e1d3;\ncolor: #1b1b1a;\ncolumn-rule: 1px solid #1b1b1a;\nletter-spacing: -.02em;'
    },
    'vellum': {
      label: '半透明纸', en: 'Vellum', family: '材质', renderer: 'paper', variant: 'vellum',
      palette: ['#e8e2d4', '#f6f1e7', '#cfc4ae', '#fb7a5e', '#5b7cfa'],
      note: '层叠硫酸纸 / 透光叠色 / 柔和边缘',
      tags: ['透光', '叠层', '轻薄'],
      css: 'background: linear-gradient(135deg,#f6f1e7cc,#cfc4ae66);\nbackdrop-filter: blur(6px);\nbox-shadow: inset 0 0 0 1px #ffffffaa, 0 18px 40px #0000000d;'
    },
    'washi': {
      label: '和纸', en: 'Washi', family: '材质', renderer: 'paper', variant: 'washi',
      palette: ['#f2ecdf', '#22231f', '#b33a2f', '#7c8a6e', '#c9bca4'],
      note: '楮纸长纤维 / 留白 / 朱红印章',
      tags: ['日式', '纤维', '留白'],
      css: 'background-color: #f2ecdf;\nbackground-image: repeating-linear-gradient(115deg, transparent 0 18px, #c9bca455 19px, transparent 20px 43px);'
    },
    'warm-paper': {
      label: '暖白纸感', en: 'Warm Off-white', family: '材质', renderer: 'paper', variant: 'minimal',
      palette: ['#f2eee4', '#141414', '#e0562e', '#a9b3a1', '#c9c1b2'],
      note: '奶油暖白 / 墨黑字 / 少量朱橙',
      tags: ['极简', '暖白', '编辑'],
      css: 'background: #f2eee4;\ncolor: #141414;\naccent-color: #e0562e;\nfont-family: Georgia, "Times New Roman", serif;'
    },
    'archival-scan': {
      label: '档案扫描', en: 'Archival Scan', family: '印刷', renderer: 'paper', variant: 'archive',
      palette: ['#d9c7a4', '#352a1e', '#8c2f24', '#e7dcc5', '#63747a'],
      note: '泛黄档案纸 / 编号戳印 / 折痕扫描',
      tags: ['档案', '旧纸', '印章'],
      css: 'background: #d9c7a4;\nbackground-image: linear-gradient(#352a1e0a 1px, transparent 1px), linear-gradient(90deg,#352a1e0a 1px, transparent 1px);\nbackground-size: 22px 22px;\nfilter: sepia(.25);'
    },
    'folded-paper': {
      label: '折纸与模切', en: 'Folded Paper', family: '材质', renderer: 'paper', variant: 'fold',
      palette: ['#f4f0e6', '#e6603c', '#1f4fd8', '#f2c94c', '#1b1b1b'],
      note: '折痕明暗 / 纸片投影 / 模切轮廓',
      tags: ['折纸', '投影', '几何'],
      css: 'background: linear-gradient(135deg,#fff 0 49.6%,#d9d2c2 50%,#f4f0e6 50.4%);\nclip-path: polygon(0 0,100% 0,100% 78%,72% 100%,0 86%);\nfilter: drop-shadow(0 16px 18px #0003);'
    },

    /* ───────────── 02 · GRAIN & PHOTO ───────────── */
    'film-grain': {
      label: '胶片颗粒', en: 'Film Grain', family: '光学', renderer: 'grain', variant: 'film',
      palette: ['#17140f', '#d8a35c', '#7e9b8a', '#e6d4b8', '#ff5e3a'],
      note: '银盐颗粒 / 漏光渐变 / 暗角与时间码',
      tags: ['胶片', '漏光', '暗角'],
      css: 'background: radial-gradient(circle at 72% 28%,#d8a35c88,transparent 42%),#17140f;\nfilter: contrast(1.08) saturate(.85);\n/* overlay noise: baseFrequency=".9" numOctaves="2" opacity=".32" */'
    },
    'noise-overlay': {
      label: '噪点叠加', en: 'Noise Overlay', family: '数字', renderer: 'grain', variant: 'noise',
      palette: ['#0f1112', '#a9b2b8', '#c8f169', '#353a3e', '#e8ecef'],
      note: '高斯噪点场 / 低对比层次 / 屏幕混合',
      tags: ['噪点', '叠加', '纹理'],
      css: 'background: #0f1112;\nbackground-image: url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'120\' height=\'120\'%3E%3Cfilter id=\'n\'%3E%3CfeTurbulence baseFrequency=\'.95\' numOctaves=\'2\'/%3E%3C/filter%3E%3Crect width=\'100%25\' height=\'100%25\' filter=\'url(%23n)\' opacity=\'.5\'/%3E%3C/svg%3E");\nmix-blend-mode: screen;'
    },
    'grainy-gradient': {
      label: '颗粒渐变', en: 'Grainy Gradient', family: '光学', renderer: 'grain', variant: 'gradient',
      palette: ['#0c1014', '#c8f169', '#f2a36b', '#5b6cff', '#f5d7b8'],
      note: '酸橙×蜜桃×靛蓝 / 柔焦色团 / 粗颗粒',
      tags: ['渐变', '颗粒', '荧光'],
      css: 'background: radial-gradient(circle at 18% 24%,#c8f169,transparent 48%), radial-gradient(circle at 82% 34%,#f2a36b,transparent 46%), radial-gradient(circle at 55% 84%,#5b6cff,transparent 52%),#0c1014;\nfilter: contrast(1.05);'
    },
    'dark-cinematic': {
      label: '暗黑电影感', en: 'Dark Cinematic', family: '光学', renderer: 'grain', variant: 'cinema',
      palette: ['#090a0c', '#e3d4b5', '#9a2f24', '#4c6474', '#f2a36b'],
      note: '低调布光 / 雾化光束 / 宽银幕字幕',
      tags: ['电影', '暗调', '光束'],
      css: 'background: linear-gradient(115deg,#090a0c 28%,#4c647455 48%,#e3d4b51f 55%,#090a0c 72%),#090a0c;\ncolor: #e3d4b5;\nletter-spacing: .18em;'
    },
    'monochrome': {
      label: '单色肌理', en: 'Monochrome Texture', family: '构成', renderer: 'grain', variant: 'mono',
      palette: ['#e9e7e1', '#111214', '#7c8085', '#c9c6bd', '#2c2f33'],
      note: '黑白灰阶 / 粗噪点 / 单色几何',
      tags: ['单色', '灰阶', '克制'],
      css: 'background: #e9e7e1;\ncolor: #111214;\nfilter: grayscale(1) contrast(1.06);'
    },

    /* ───────────── 03 · PRINT ───────────── */
    'risograph': {
      label: '孔版印刷', en: 'Risograph', family: '印刷', renderer: 'print', variant: 'riso',
      palette: ['#f2ead9', '#ff4e6a', '#2f55ff', '#ffd23f', '#16151a'],
      note: '荧光粉×群青 / 套印错位 / 油墨砂点',
      tags: ['Riso', '叠印', '荧光'],
      css: 'background: #f2ead9;\ncolor: #ff4e6a;\nmix-blend-mode: multiply;\ntext-shadow: .06em .05em 0 #2f55ff;'
    },
    'halftone': {
      label: '半色调网点', en: 'Halftone', family: '印刷', renderer: 'print', variant: 'halftone',
      palette: ['#ece6d8', '#121212', '#ff5a36', '#3b6cff', '#f7f2e6'],
      note: '大小渐变网点 / 双色套印 / 放大镜质感',
      tags: ['网点', '半色调', '印刷'],
      css: 'background-color: #ece6d8;\nbackground-image: radial-gradient(#121212 1.2px, transparent 1.4px);\nbackground-size: 7px 7px;'
    },
    'screenprint': {
      label: '丝网印刷', en: 'Screenprint', family: '印刷', renderer: 'print', variant: 'screen',
      palette: ['#e8e2d2', '#ff5a2a', '#0f2fbf', '#111111', '#f1c84b'],
      note: '大色块平涂 / 套准十字 / 厚墨边缘',
      tags: ['丝印', '色块', '套准'],
      css: 'background: #e8e2d2;\ncolor: #111;\nborder: 8px solid #ff5a2a;\nbox-shadow: inset 0 0 0 2px #0f2fbf;'
    },
    'photocopy': {
      label: '复印机粗粝质感', en: 'Photocopy', family: '印刷', renderer: 'print', variant: 'xerox',
      palette: ['#e7e4dc', '#111111', '#5b5b58', '#b9b6ad', '#ff3d2e'],
      note: '高反差黑白 / 滚筒条纹 / 复印脏点',
      tags: ['复印', '粗粝', '黑白'],
      css: 'background: #e7e4dc;\ncolor: #111;\nfilter: grayscale(1) contrast(1.5);\ntext-shadow: 2px 0 #1116, -2px 0 #1113;'
    },
    'letterpress': {
      label: '凸版印刷', en: 'Letterpress', family: '印刷', renderer: 'print', variant: 'letterpress',
      palette: ['#eee8da', '#1b1a18', '#b5aa96', '#8a2c25', '#c7f169'],
      note: '压凹字面 / 斜向高光 / 棉纸厚度',
      tags: ['凸版', '压印', '纸厚'],
      css: 'background: #eee8da;\ncolor: #1b1a18;\ntext-shadow: 0 1px 0 #fff, 0 -1px 1px #0006, 1px 2px 2px #0002;\nletter-spacing: .04em;'
    },
    'gold-foil': {
      label: '烫金与全息箔', en: 'Foil Stamping', family: '印刷', renderer: 'print', variant: 'foil',
      palette: ['#101216', '#d8b777', '#fff1cc', '#7b5cff', '#3dffd0'],
      note: '金属箔压印 / 虹彩反光 / 黑卡基底',
      tags: ['烫金', '镭射', '箔'],
      css: 'background: linear-gradient(110deg,#101216 20%,#d8b777 38%,#fff1cc 47%,#7b5cff 55%,#3dffd0 62%,#101216 82%);\n-webkit-background-clip: text;\ncolor: transparent;'
    },

    /* ───────────── 04 · GLASS & SOFT UI ───────────── */
    'glassmorphism': {
      label: '玻璃拟态', en: 'Glassmorphism', family: '光学', renderer: 'glass', variant: 'glass',
      palette: ['#1a1038', '#ff7ab8', '#6e8bff', '#9ef7e0', '#f5f0ff'],
      note: '彩色光团 / 磨砂背板 / 半透明白描边',
      tags: ['毛玻璃', '描边', '光团'],
      css: 'background: linear-gradient(135deg,#1a1038,#3b1e6e);\nbackdrop-filter: blur(18px) saturate(1.4);\nborder: 1px solid rgba(255,255,255,.28);\nbox-shadow: 0 24px 60px #0006;'
    },
    'liquid-glass': {
      label: '液态玻璃', en: 'Liquid Glass', family: '光学', renderer: 'glass', variant: 'liquid',
      palette: ['#0b1b2a', '#7be0ff', '#ff9b64', '#d7c4ff', '#ffffff'],
      note: '液态透镜 / 边缘折射 / 流动高光',
      tags: ['液态', '折射', '透镜'],
      css: 'background: radial-gradient(circle at 30% 20%,#7be0ff66,transparent 45%), #0b1b2a;\nbackdrop-filter: blur(22px) saturate(1.6);\nborder-radius: 32px;\nbox-shadow: inset 0 1px 1px #fff8, inset 0 -18px 32px #7be0ff33, 0 24px 60px #0008;'
    },
    'acrylic': {
      label: '亚克力', en: 'Acrylic', family: '光学', renderer: 'glass', variant: 'acrylic',
      palette: ['#101216', '#ff5d8f', '#40d9ff', '#ffd84d', '#f4f1ea'],
      note: '高饱和透光板 / 硬边高光 / 叠色',
      tags: ['透光', '色板', '高光'],
      css: 'background: linear-gradient(135deg,#ff5d8fcc,#40d9ffcc);\nborder: 1px solid #ffffff66;\nbox-shadow: 0 0 0 1px #ffffff22, 0 24px 50px #0008, inset 0 1px 0 #ffffff99;\nbackdrop-filter: blur(8px);'
    },
    'resin': {
      label: '树脂材质', en: 'Resin', family: '光学', renderer: 'glass', variant: 'resin',
      palette: ['#0c1512', '#ff9d3c', '#ffd66b', '#38c9a5', '#fff4d8'],
      note: '琥珀包裹体 / 内部气泡 / 镜面高光',
      tags: ['琥珀', '气泡', '光泽'],
      css: 'background: radial-gradient(circle at 32% 28%,#ffd66b,#ff9d3c 42%,#7a3b12 72%,#0c1512);\nborder-radius: 48% 52% 62% 38% / 44% 40% 60% 56%;\nbox-shadow: inset 10px 12px 24px #fff6, 0 30px 60px #0009;'
    },
    'ceramic': {
      label: '陶瓷釉面', en: 'Ceramic Glaze', family: '材质', renderer: 'glass', variant: 'ceramic',
      palette: ['#ebe6dc', '#d9d1c2', '#a9b8c9', '#2b3c52', '#c7a269'],
      note: '温润釉色 / 柔和反光 / 细密开片',
      tags: ['釉面', '开片', '手作'],
      css: 'background: radial-gradient(circle at 30% 25%,#fff 0,#ebe6dc 32%,#c9c5bd 70%,#a9b8c9 100%);\nborder-radius: 46% 54% 58% 42% / 52% 44% 56% 48%;\nbox-shadow: inset -14px -18px 36px #2b3c5233, 0 24px 48px #0002;'
    },
    'soft-ui': {
      label: '拟物与柔和阴影', en: 'Soft UI', family: '界面', renderer: 'glass', variant: 'softui',
      palette: ['#dfe3ea', '#f7f9fc', '#b6bfce', '#6c7bff', '#1d2533'],
      note: '同色系浮雕 / 内外阴影 / 圆润控件',
      tags: ['新拟态', '浮雕', '柔和'],
      css: 'background: #dfe3ea;\nborder-radius: 22px;\nbox-shadow: 10px 10px 24px #b6bfce, -10px -10px 24px #ffffff, inset 0 0 0 1px #ffffff80;\ncolor: #1d2533;'
    },

    /* ───────────── 05 · METAL, STONE & FABRIC ───────────── */
    'brushed-metal': {
      label: '拉丝金属', en: 'Brushed Metal', family: '材质', renderer: 'metal', variant: 'brushed',
      palette: ['#22262b', '#c3cad1', '#7d8892', '#f1f4f7', '#c8f169'],
      note: '定向拉丝 / 各向异性高光 / 冷灰渐变',
      tags: ['金属', '拉丝', '冷调'],
      css: 'background: repeating-linear-gradient(0deg,#22262b 0 2px,#3a4046 2px 3px,#c3cad1 3px 4px);\nbackground-blend-mode: overlay;\nfilter: contrast(1.1);'
    },
    'liquid-metal': {
      label: '液态金属', en: 'Liquid Chrome', family: '材质', renderer: 'metal', variant: 'chrome',
      palette: ['#0b0d10', '#dfe7ee', '#7a8b99', '#f7fbff', '#b9c6ff'],
      note: '铬面起伏 / 锐利反射 / 冷调镜面',
      tags: ['铬', '镜面', '液态'],
      css: 'background: conic-gradient(from 210deg at 50% 50%,#0b0d10,#dfe7ee,#7a8b99,#f7fbff,#b9c6ff,#0b0d10);\nborder-radius: 48% 52% 36% 64% / 56% 42% 58% 44%;\nfilter: contrast(1.2);'
    },
    'concrete': {
      label: '混凝土', en: 'Concrete', family: '材质', renderer: 'stone', variant: 'concrete',
      palette: ['#8a8984', '#5b5b57', '#c2c0b8', '#1c1c1b', '#d8b25e'],
      note: '粗骨料孔洞 / 浇筑接缝 / 工业灰',
      tags: ['建筑', '粗野', '灰'],
      css: 'background-color: #8a8984;\nbackground-image: radial-gradient(#5b5b57 1px,transparent 1.4px), linear-gradient(90deg,#0000 49.5%,#1c1c1b 50%,#0000 50.5%);\nbackground-size: 9px 9px, 180px 100%;'
    },
    'marble': {
      label: '石材与大理石', en: 'Marble & Stone', family: '材质', renderer: 'stone', variant: 'marble',
      palette: ['#e9e6de', '#b7b3aa', '#7e8b94', '#c9a25f', '#25262a'],
      note: '矿物质脉络 / 石材裂纹 / 温润抛光',
      tags: ['大理石', '矿脉', '抛光'],
      css: 'background: linear-gradient(115deg,#e9e6de 0 38%,#7e8b94 39%,#e9e6de 40% 58%,#c9a25f 59%,#e9e6de 60%);\nbackground-size: 180% 180%;\nfilter: contrast(1.05);'
    },
    'wood': {
      label: '木纹', en: 'Wood Grain', family: '材质', renderer: 'stone', variant: 'wood',
      palette: ['#7b4b2a', '#4b2c18', '#c18b54', '#e2b77f', '#2a1a10'],
      note: '年轮曲线 / 深色导管 / 暖棕木色',
      tags: ['木纹', '年轮', '自然'],
      css: 'background: repeating-radial-gradient(ellipse at 15% 50%,#7b4b2a 0 12px,#4b2c18 13px 15px,#c18b54 16px 26px,#7b4b2a 27px 34px);'
    },
    'leather': {
      label: '皮革', en: 'Leather Grain', family: '材质', renderer: 'stone', variant: 'leather',
      palette: ['#3b2418', '#5a3725', '#c18b5e', '#1e130d', '#d9b38c'],
      note: '荔枝纹粒面 / 暖棕包浆 / 缝线压痕',
      tags: ['皮革', '粒面', '手作'],
      css: 'background-color: #3b2418;\nbackground-image: radial-gradient(#1e130d 22%,transparent 24%), radial-gradient(#5a3725 20%,transparent 22%);\nbackground-size: 9px 9px, 13px 13px;\nbox-shadow: inset 0 0 60px #0008;'
    },
    'rubber': {
      label: '橡胶', en: 'Rubber Matte', family: '材质', renderer: 'fabric', variant: 'rubber',
      palette: ['#141518', '#2a2d33', '#c8f169', '#0e0f11', '#6b7280'],
      note: '哑光黑橡胶 / 细密凸点 / 工业握感',
      tags: ['橡胶', '哑光', '工业'],
      css: 'background-color: #141518;\nbackground-image: radial-gradient(#2a2d33 34%,transparent 36%);\nbackground-size: 6px 6px;\nbox-shadow: inset 0 1px 0 #ffffff0d, inset 0 -20px 40px #0008;'
    },
    'linen': {
      label: '亚麻织物', en: 'Linen Weave', family: '材质', renderer: 'fabric', variant: 'linen',
      palette: ['#d9cdb8', '#b9a98d', '#f0e8d8', '#5b6650', '#3a352b'],
      note: '经纬交错 / 天然麻结 / 米色织物',
      tags: ['亚麻', '经纬', '自然'],
      css: 'background-color: #d9cdb8;\nbackground-image: repeating-linear-gradient(0deg,#b9a98d55 0 1px,transparent 1px 4px), repeating-linear-gradient(90deg,#b9a98d55 0 1px,transparent 1px 4px);'
    },
    'canvas': {
      label: '画布肌理', en: 'Canvas Texture', family: '材质', renderer: 'fabric', variant: 'canvas',
      palette: ['#e6dfd0', '#c9bfaa', '#2f4f8f', '#e2603d', '#f4efe4'],
      note: '粗网格底纹 / 厚涂色块 / 画框边缘',
      tags: ['画布', '厚涂', '网格'],
      css: 'background-color: #e6dfd0;\nbackground-image: repeating-linear-gradient(0deg,#c9bfaa88 0 2px,transparent 2px 5px), repeating-linear-gradient(90deg,#c9bfaa88 0 2px,transparent 2px 5px);\nbox-shadow: inset 0 0 0 14px #f4efe4;'
    },
    'woven': {
      label: '编织纹', en: 'Woven Pattern', family: '构成', renderer: 'fabric', variant: 'woven',
      palette: ['#14100c', '#e07a3f', '#2f8f83', '#f2d49b', '#c94f3d'],
      note: '经纬色带 / 篮子编织 / 民族几何',
      tags: ['编织', '色带', '手工艺'],
      css: 'background: repeating-linear-gradient(45deg,#e07a3f 0 12px,#14100c 12px 20px), repeating-linear-gradient(-45deg,#2f8f83 0 12px,#14100c 12px 20px);\nbackground-blend-mode: screen;'
    },
    'velvet': {
      label: '天鹅绒与缎面', en: 'Velvet & Satin', family: '材质', renderer: 'fabric', variant: 'velvet',
      palette: ['#1a0b2e', '#6b2d8f', '#e07ac9', '#ffd1ec', '#2a1240'],
      note: '垂坠褶皱 / 丝缎高光 / 深紫光影',
      tags: ['丝绒', '褶皱', '奢华'],
      css: 'background: linear-gradient(115deg,#1a0b2e 8%,#6b2d8f 34%,#e07ac9 46%,#ffd1ec 50%,#6b2d8f 56%,#1a0b2e 86%);\nfilter: contrast(1.06);'
    },

    /* ───────────── 06 · WATER & LIGHT ───────────── */
    'water': {
      label: '水波', en: 'Water Ripple', family: '光学', renderer: 'water', variant: 'water',
      palette: ['#052033', '#1d7fa8', '#7fe3f0', '#d9fbff', '#ffb86b'],
      note: '同心涟漪 / 折射错位 / 清澈水蓝',
      tags: ['水波', '折射', '清透'],
      css: 'background: radial-gradient(circle at 50% 50%,#d9fbff 0 4%,#7fe3f0 5% 12%,#1d7fa8 13% 24%,#052033 25% 100%);\nbackground-size: 80px 80px;\nfilter: blur(1px) contrast(1.15);'
    },
    'caustics': {
      label: '水下焦散', en: 'Underwater Caustics', family: '光学', renderer: 'water', variant: 'caustics',
      palette: ['#031b24', '#0e5a6b', '#3fe0d0', '#e6fff9', '#0a3340'],
      note: '焦散光网 / 深水青蓝 / 流动光斑',
      tags: ['焦散', '水下', '光网'],
      css: 'background: radial-gradient(circle at 40% 38%,#e6fff966,transparent 34%), repeating-radial-gradient(ellipse at 30% 20%,#3fe0d022 0 6px,transparent 7px 22px),#031b24;\nfilter: blur(2px) contrast(1.2);'
    },
    'fluid': {
      label: '流体模拟', en: 'Fluid Simulation', family: '数字', renderer: 'water', variant: 'fluid',
      palette: ['#0a0d1a', '#ff5f8f', '#5b7cff', '#ffcf5b', '#46e0c0'],
      note: '大理石纹流体 / 高饱和混色 / 边界扩散',
      tags: ['流体', '混色', 'WebGL'],
      css: 'background: conic-gradient(from 140deg at 44% 56%,#ff5f8f,#5b7cff,#46e0c0,#ffcf5b,#ff5f8f);\nfilter: blur(16px) saturate(1.5) contrast(1.1);'
    },
    'aurora': {
      label: '极光与虹彩', en: 'Aurora & Iridescence', family: '光学', renderer: 'gradient', variant: 'aurora',
      palette: ['#080b1a', '#59f2c2', '#8b6cff', '#ff77c8', '#ffd06b'],
      note: '流动极光带 / 油膜彩虹 / 深空底色',
      tags: ['极光', '虹彩', '渐变'],
      css: 'background: linear-gradient(115deg,#080b1a 10%,#59f2c2 30%,#8b6cff 48%,#ff77c8 64%,#ffd06b 78%,#080b1a 92%);\nbackground-size: 220% 100%;\nfilter: blur(18px) saturate(1.4);'
    },
    'mesh-gradient': {
      label: '网格渐变', en: 'Mesh Gradient', family: '光学', renderer: 'gradient', variant: 'mesh',
      palette: ['#0d1017', '#ff6a88', '#5d5fef', '#3ddad7', '#ffd166'],
      note: '多色光域 / 深色底 / 柔焦过渡',
      tags: ['Mesh', '光域', '暗色'],
      css: 'background: radial-gradient(at 14% 22%,#ff6a88 0,transparent 42%), radial-gradient(at 82% 18%,#5d5fef 0,transparent 46%), radial-gradient(at 68% 82%,#3ddad7 0,transparent 44%), radial-gradient(at 24% 86%,#ffd166 0,transparent 40%),#0d1017;'
    },
    'duotone': {
      label: '双色渐变', en: 'Duotone', family: '构成', renderer: 'gradient', variant: 'duotone',
      palette: ['#f2efe6', '#ff5d3a', '#1c3fd1', '#ffd9a0', '#111111'],
      note: '两色强对比 / 径向光晕 / 海报构成',
      tags: ['双色', '渐变', '海报'],
      css: 'background: radial-gradient(circle at 64% 42%,#ff5d3a,#1c3fd1 68%);\ncolor: #f2efe6;\nmix-blend-mode: normal;'
    },

    /* ───────────── 07 · DIGITAL & GLITCH ───────────── */
    'glitch': {
      label: '故障艺术', en: 'Glitch', family: '数字', renderer: 'digital', variant: 'glitch',
      palette: ['#0a0b0f', '#00e5ff', '#ff2e88', '#f5f2ff', '#b4ff39'],
      note: 'RGB 通道错位 / 横向撕裂 / 扫描线',
      tags: ['故障', '色差', 'RGB'],
      css: 'background: #0a0b0f;\ncolor: #f5f2ff;\ntext-shadow: .04em 0 #00e5ff, -.04em 0 #ff2e88;\nclip-path: polygon(0 0,100% 0,100% 42%,0 44%,0 58%,100% 60%,100% 100%,0 100%);'
    },
    'crt': {
      label: 'CRT 与终端', en: 'CRT Terminal', family: '数字', renderer: 'digital', variant: 'crt',
      palette: ['#03110a', '#7dff9b', '#c8f169', '#f2a36b', '#eaffea'],
      note: '荧光绿字符 / 扫描线 / 球面屏幕暗角',
      tags: ['终端', '扫描线', '复古'],
      css: 'background: #03110a;\ncolor: #7dff9b;\nfont-family: "SFMono-Regular", Consolas, monospace;\ntext-shadow: 0 0 8px #7dff9b, 0 0 22px #7dff9b88;\n/* overlay: repeating-linear-gradient(0deg,#0000 0 2px,#0006 3px) */'
    },
    'pixel': {
      label: '像素艺术', en: 'Pixel Art', family: '数字', renderer: 'digital', variant: 'pixel',
      palette: ['#101425', '#ff5d8f', '#41d9ff', '#ffe066', '#7b61ff'],
      note: '低分辨率网格 / 阶梯状轮廓 / 霓虹夜景',
      tags: ['像素', '8-bit', '网格'],
      css: 'image-rendering: pixelated;\nbackground: linear-gradient(#101425 45%,#7b61ff 45% 58%,#ff5d8f 58%);\nbackground-size: 8px 8px;'
    },
    'ascii': {
      label: 'ASCII 字符画', en: 'ASCII Art', family: '数字', renderer: 'digital', variant: 'ascii',
      palette: ['#0a0c0e', '#c8f169', '#f2a36b', '#e9ecef', '#4c5a60'],
      note: '等宽字符密度 / 明暗映射 / 终端图表',
      tags: ['字符', '等宽', '极客'],
      css: 'background: #0a0c0e;\ncolor: #c8f169;\nfont: 600 12px/1.05 "SFMono-Regular", Consolas, monospace;\nwhite-space: pre;\nletter-spacing: 0;'
    },
    'dither': {
      label: '抖动效果', en: 'Dithering', family: '数字', renderer: 'digital', variant: 'dither',
      palette: ['#0c0d10', '#f4f1ea', '#c8f169', '#6b7280', '#ff7a4d'],
      note: '有序抖动矩阵 / 1-bit 像素 / 复古打印',
      tags: ['Dither', '1-bit', '点阵'],
      css: 'background-color: #0c0d10;\nbackground-image: radial-gradient(#c8f169 1px, transparent 1.2px);\nbackground-size: 3px 3px;\nfilter: contrast(1.2);'
    },
    'lowpoly': {
      label: '低多边形', en: 'Low Poly', family: '空间', renderer: 'digital', variant: 'lowpoly',
      palette: ['#0b1026', '#ff7a59', '#3f7cff', '#36d6c3', '#ffd166'],
      note: '三角面片 / 渐变折光 / 数字地形',
      tags: ['低模', '三角面', '3D'],
      css: 'background: linear-gradient(135deg,#0b1026,#3f7cff 48%,#36d6c3 72%,#ff7a59);\nclip-path: polygon(0 34%,28% 6%,58% 28%,100% 0,100% 100%,0 100%);'
    },
    'topo': {
      label: '地形等高线', en: 'Topographic Lines', family: '空间', renderer: 'digital', variant: 'topo',
      palette: ['#10130f', '#c8f169', '#e8e2d2', '#f2a36b', '#2c3b2e'],
      note: '等高线层叠 / 地形测绘 / 荧光标注',
      tags: ['等高线', '地图', '地形'],
      css: 'background: repeating-radial-gradient(ellipse at 62% 44%,#0000 0 14px,#c8f169 15px 16px),#10130f;\nfilter: contrast(1.1);'
    },
    'blueprint': {
      label: '蓝图与工程制图', en: 'Blueprint Grid', family: '空间', renderer: 'tech', variant: 'blueprint',
      palette: ['#0b2a4a', '#d7ecff', '#7db8e8', '#c8f169', '#ff8a5b'],
      note: '细网格与主网格 / 制图标注 / 工程蓝',
      tags: ['蓝图', '制图', '网格'],
      css: 'background-color: #0b2a4a;\nbackground-image: linear-gradient(#d7ecff22 1px,transparent 1px), linear-gradient(90deg,#d7ecff22 1px,transparent 1px), linear-gradient(#d7ecff44 1px,transparent 1px), linear-gradient(90deg,#d7ecff44 1px,transparent 1px);\nbackground-size: 10px 10px,10px 10px,50px 50px,50px 50px;'
    },
    'isometric': {
      label: '等距网格', en: 'Isometric Grid', family: '空间', renderer: 'tech', variant: 'isometric',
      palette: ['#0d1117', '#c8f169', '#6f8cff', '#ff8a5b', '#f4f1ea'],
      note: '30° 等距轴 / 积木模块 / 空间叠放',
      tags: ['等距', '积木', '空间'],
      css: 'background-color: #0d1117;\nbackground-image: repeating-linear-gradient(30deg,#ffffff12 0 1px,transparent 1px 28px), repeating-linear-gradient(150deg,#ffffff12 0 1px,transparent 1px 28px);'
    },

    /* ───────────── 08 · PATTERN ───────────── */
    'moire': {
      label: '摩尔纹', en: 'Moiré Pattern', family: '构成', renderer: 'pattern', variant: 'moire',
      palette: ['#0b0c10', '#c8f169', '#ff6b6b', '#7c9cff', '#f0ead8'],
      note: '同心线干涉 / 波纹错觉 / 双色叠栅',
      tags: ['摩尔纹', '干涉', '光学'],
      css: 'background: repeating-radial-gradient(circle at 40% 50%,#c8f169 0 1px,transparent 2px 6px), repeating-radial-gradient(circle at 60% 50%,#ff6b6b 0 1px,transparent 2px 6px),#0b0c10;'
    },
    'tile': {
      label: '瓷砖与几何纹样', en: 'Tile Pattern', family: '构成', renderer: 'pattern', variant: 'tile',
      palette: ['#f0e8d8', '#1e4d6b', '#e07a3f', '#2e8f7a', '#f2c94c'],
      note: '重复单元 / 星形与十字 / 手绘釉色',
      tags: ['花砖', '重复', '纹样'],
      css: 'background-color: #f0e8d8;\nbackground-image: radial-gradient(circle,#1e4d6b 0 6px,transparent 7px), conic-gradient(from 45deg,#e07a3f 0 25%,#2e8f7a 0 50%,#f2c94c 0 75%,#1e4d6b 0);\nbackground-size: 44px 44px;'
    },
    'dotmatrix': {
      label: '点阵', en: 'Dot Matrix', family: '构成', renderer: 'pattern', variant: 'dots',
      palette: ['#0e1014', '#c8f169', '#ff8a5b', '#f3f1ea', '#565e66'],
      note: '矩阵圆点 / 大小波场 / LED 显示感',
      tags: ['点阵', '波场', 'LED'],
      css: 'background-color: #0e1014;\nbackground-image: radial-gradient(#c8f169 1.4px,transparent 1.6px);\nbackground-size: 9px 9px;\nfilter: drop-shadow(0 0 6px #c8f16988);'
    },
    'botanical': {
      label: '植物纹样', en: 'Botanical Pattern', family: '构成', renderer: 'pattern', variant: 'botanical',
      palette: ['#12372a', '#e9e2cf', '#f2a36b', '#9bc48a', '#0a2119'],
      note: '叶片印章 / 对称枝蔓 / 深绿底',
      tags: ['植物', '纹样', '自然'],
      css: 'background-color: #12372a;\nbackground-image: radial-gradient(ellipse at 50% 20%,#e9e2cf 0 10%,transparent 11%), radial-gradient(ellipse at 50% 80%,#9bc48a 0 10%,transparent 11%);\nbackground-size: 42px 42px;'
    },

    /* ───────────── 09 · TYPE & EDITORIAL ───────────── */
    'editorial': {
      label: '衬线编辑', en: 'Serif Editorial', family: '字体', renderer: 'type', variant: 'editorial',
      palette: ['#f1ecdf', '#151413', '#b33a2f', '#8c8679', '#d9d0be'],
      note: '高对比衬线 / 斜体大字 / 细线分栏',
      tags: ['衬线', '编辑', '纸刊'],
      css: 'font-family: "Didot", "Bodoni 72", Georgia, serif;\nfont-style: italic;\nletter-spacing: -.04em;\nborder-top: 1px solid #151413;\nborder-bottom: 1px solid #151413;'
    },
    'swiss': {
      label: '瑞士平面', en: 'Swiss Grid', family: '字体', renderer: 'type', variant: 'swiss',
      palette: ['#f1eee5', '#e63324', '#111214', '#c8c4b8', '#1f4fd8'],
      note: '严格网格 / 无衬线大字 / 红黑留白',
      tags: ['网格', '无衬线', '国际主义'],
      css: 'font-family: "Helvetica Neue", Arial, sans-serif;\nfont-weight: 800;\nletter-spacing: -.06em;\nbackground: linear-gradient(90deg,transparent 24.8%,#111 25%,transparent 25.2%,transparent 74.8%,#111 75%,transparent 75.2%),#f1eee5;'
    },
    'bauhaus': {
      label: '包豪斯', en: 'Bauhaus', family: '构成', renderer: 'type', variant: 'bauhaus',
      palette: ['#f0e9d8', '#e63324', '#1e4fd8', '#f2c230', '#151515'],
      note: '三原色 / 圆方三角 / 几何构成',
      tags: ['包豪斯', '三原色', '几何'],
      css: 'background: linear-gradient(90deg,#e63324 0 33%,#f2c230 33% 66%,#1e4fd8 66%);\ncolor: #151515;\nclip-path: circle(48% at 50% 50%);'
    },
    'brutalist': {
      label: '新粗野主义', en: 'Neo-Brutalist', family: '字体', renderer: 'type', variant: 'brutal',
      palette: ['#eae7de', '#0d0d0d', '#ff4d2e', '#1f4fff', '#c8f169'],
      note: '粗黑描边 / 硬阴影 / 原生控件感',
      tags: ['粗野', '硬阴影', '大字'],
      css: 'background: #eae7de;\ncolor: #0d0d0d;\nborder: 3px solid #0d0d0d;\nbox-shadow: 8px 8px 0 #0d0d0d;\nfont-family: "Courier New", monospace;\nfont-weight: 800;'
    },
    'luxury': {
      label: '奢侈品视觉', en: 'Luxury Editorial', family: '字体', renderer: 'type', variant: 'luxury',
      palette: ['#0c0c0d', '#d8b777', '#f6ead0', '#6b1f2a', '#2c2c2e'],
      note: '黑金配色 / 细衬线 / 宽字距',
      tags: ['黑金', '高级', '时尚'],
      css: 'background: #0c0c0d;\ncolor: #d8b777;\nfont-family: "Didot", "Bodoni 72", Georgia, serif;\nletter-spacing: .26em;\ntext-transform: uppercase;\nborder: 1px solid #d8b77766;'
    },
    'kinetic': {
      label: '动态字体', en: 'Kinetic Type', family: '字体', renderer: 'type', variant: 'kinetic',
      palette: ['#0d0e12', '#c8f169', '#ff6b9a', '#6f8cff', '#f4f1ea'],
      note: '错位重影 / 速度残像 / 大字滚动',
      tags: ['动效', '重影', '大字'],
      css: 'background: #0d0e12;\ncolor: #f4f1ea;\nfont-weight: 900;\nletter-spacing: -.07em;\ntext-shadow: .07em 0 #c8f169, .14em 0 #ff6b9a55, .21em 0 #6f8cff33;'
    },
    'maximal': {
      label: '极繁主义', en: 'Maximalism', family: '艺术', renderer: 'type', variant: 'maximal',
      palette: ['#ff5a3c', '#ffd23f', '#1f4fff', '#f4efe4', '#161616'],
      note: '高密度拼贴 / 撞色 / 贴纸与符号',
      tags: ['极繁', '撞色', '拼贴'],
      css: 'background: repeating-linear-gradient(45deg,#ff5a3c 0 24px,#ffd23f 24px 48px,#1f4fff 48px 72px,#f4efe4 72px 96px);\ncolor: #161616;\nmix-blend-mode: hard-light;'
    },
    'mono-type': {
      label: '等宽与实验字体', en: 'Mono Specimen', family: '字体', renderer: 'type', variant: 'mono',
      palette: ['#0c0f0d', '#c8f169', '#e8ede9', '#ff8a5b', '#3d4a43'],
      note: '等宽字符 / 字形标本 / 代码注释',
      tags: ['等宽', '字标', '实验'],
      css: 'background: #0c0f0d;\ncolor: #c8f169;\nfont-family: "SFMono-Regular", Consolas, monospace;\nletter-spacing: .08em;\ntext-transform: uppercase;'
    },

    /* ───────────── 10 · COLLAGE & PAINT ───────────── */
    'collage': {
      label: '剪纸拼贴', en: 'Paper Collage', family: '艺术', renderer: 'collage', variant: 'collage',
      palette: ['#e9dfcc', '#e24b33', '#2563c9', '#f2c94c', '#1c2b23'],
      note: '撕纸边缘 / 胶带与投影 / 色纸叠放',
      tags: ['拼贴', '撕纸', '色块'],
      css: 'background: #e9dfcc;\nclip-path: polygon(0 4%,42% 0,100% 7%,96% 48%,100% 94%,48% 100%,3% 92%);\nbox-shadow: 8px 10px 0 #1c2b2333;\nfilter: drop-shadow(0 10px 16px #0002);'
    },
    'doodle': {
      label: '手绘涂鸦', en: 'Hand-drawn Doodle', family: '艺术', renderer: 'collage', variant: 'doodle',
      palette: ['#f3eddf', '#161616', '#ff5a3c', '#2f63ff', '#ffd23f'],
      note: '马克笔线条 / 随手涂写 / 贴纸星星',
      tags: ['涂鸦', '手绘', '随性'],
      css: 'background: #f3eddf;\ncolor: #161616;\nfont-family: "Comic Sans MS", "Marker Felt", cursive;\nborder: 3px dashed #161616;\ntransform: rotate(-1.5deg);'
    },
    'ink': {
      label: '墨迹渗化', en: 'Ink Bleed', family: '艺术', renderer: 'collage', variant: 'ink',
      palette: ['#eee8da', '#14213d', '#1f3a5f', '#b23a2b', '#d9cfb8'],
      note: '墨晕扩散 / 毛边渗透 / 东方留白',
      tags: ['水墨', '渗化', '留白'],
      css: 'background: radial-gradient(circle at 38% 44%,#14213d 0 18%,#14213dcc 24%,#14213d55 34%,transparent 46%),#eee8da;\nfilter: blur(1px) contrast(1.12);'
    },
    'watercolor': {
      label: '水彩', en: 'Watercolor', family: '艺术', renderer: 'collage', variant: 'watercolor',
      palette: ['#f3eee2', '#ff7e6b', '#5aa9e6', '#ffd166', '#6cc6a3'],
      note: '透明叠色 / 水渍边缘 / 湿画晕染',
      tags: ['水彩', '晕染', '透明'],
      css: 'background: radial-gradient(circle at 28% 34%,#ff7e6b99,transparent 44%), radial-gradient(circle at 68% 40%,#5aa9e699,transparent 46%), radial-gradient(circle at 48% 74%,#ffd16699,transparent 44%),#f3eee2;\nfilter: blur(10px) saturate(1.2);'
    },
    'oilpaint': {
      label: '油画与干笔触', en: 'Oil & Dry Media', family: '艺术', renderer: 'collage', variant: 'oil',
      palette: ['#1b1814', '#e9b44c', '#c8553d', '#588b8b', '#f4e3c1'],
      note: '厚涂笔触 / 画布纹理 / 颜料堆叠',
      tags: ['油画', '笔触', '厚涂'],
      css: 'background: repeating-linear-gradient(108deg,#1b1814 0 12px,#588b8b 12px 22px,#e9b44c 22px 31px,#c8553d 31px 41px);\nfilter: contrast(1.1) saturate(.9);'
    },

    /* ───────────── 11 · GENERATIVE & SPATIAL ───────────── */
    'particles': {
      label: '粒子与生成艺术', en: 'Particles & Generative', family: '数字', renderer: 'particles', variant: 'flow',
      palette: ['#07090f', '#c8f169', '#ff8a5b', '#6f8cff', '#f4f1ea'],
      note: '粒子轨迹 / 流场扰动 / 发光核心',
      tags: ['粒子', '生成', '流场'],
      css: 'background: radial-gradient(circle at 50% 50%,#c8f16933,transparent 46%),#07090f;\nfilter: drop-shadow(0 0 14px #c8f16966);'
    },
    'orbit': {
      label: '3D 轨道与空间', en: 'Orbital 3D', family: '空间', renderer: 'particles', variant: 'orbit',
      palette: ['#080b11', '#ffb86b', '#7c9cff', '#f4efe6', '#3d4cff'],
      note: '轨道环线 / 球体渐变 / 空间坐标',
      tags: ['3D', '轨道', '空间'],
      css: 'background: radial-gradient(circle at 36% 34%,#ffb86b 0 6%,#7c9cff 22%,#1a1f4d 58%,#080b11 78%);\nborder-radius: 50%;\nbox-shadow: 0 0 0 1px #f4efe633, 0 0 80px #3d4cff66;'
    },
    'raymarch': {
      label: '光线步进与体积光', en: 'Raymarch Glow', family: '数字', renderer: 'particles', variant: 'glow',
      palette: ['#06100d', '#c8f169', '#f2a36b', '#5b7cff', '#ffffff'],
      note: '体积光晕 / 隧道透视 / 发光粒子',
      tags: ['体积光', 'Shader', '光晕'],
      css: 'background: radial-gradient(ellipse at 50% 42%,#ffffff 0,#c8f169 8%,#f2a36b55 20%,#5b7cff22 36%,transparent 58%),#06100d;\nfilter: blur(2px) contrast(1.15);'
    },

    /* ───────────── 12 · CONSOLE & INTERFACE ───────────── */
    'dashboard': {
      label: '高密度仪表盘', en: 'Dense Dashboard', family: '界面', renderer: 'console', variant: 'dashboard',
      palette: ['#0a0e12', '#c8f169', '#f2a36b', '#5ec8ff', '#8d969e'],
      note: '数据面板 / 折线柱状图 / 等宽数字',
      tags: ['仪表盘', '数据', '暗色'],
      css: 'background: #0a0e12;\ncolor: #c8f169;\nfont-family: "SFMono-Regular", Consolas, monospace;\nborder: 1px solid #ffffff14;\nbox-shadow: inset 0 0 80px #0008;'
    },
    'mission': {
      label: '任务控制台', en: 'Mission Control', family: '界面', renderer: 'console', variant: 'mission',
      palette: ['#070d12', '#8fe3ff', '#c8f169', '#ffae57', '#e8eef2'],
      note: '遥测读数 / 轨道雷达 / 十字准星',
      tags: ['航天', '遥测', 'HUD'],
      css: 'background: radial-gradient(circle at 50% 50%,#0e2c3d 0,#070d12 64%),#070d12;\ncolor: #8fe3ff;\nfont-family: "SFMono-Regular", Consolas, monospace;\nletter-spacing: .08em;'
    },
    'cyber': {
      label: '赛博与科幻界面', en: 'Cyber HUD', family: '界面', renderer: 'console', variant: 'cyber',
      palette: ['#080512', '#ff3ea5', '#28e7ff', '#f7e84b', '#e8dcff'],
      note: '霓虹描边 / 透视网格 / HUD 窗口',
      tags: ['赛博', '霓虹', 'HUD'],
      css: 'background: linear-gradient(#ff3ea522 1px,transparent 1px), linear-gradient(90deg,#28e7ff22 1px,transparent 1px),#080512;\nbackground-size: 28px 28px;\ncolor: #28e7ff;\ntext-shadow: 0 0 12px #28e7ff;\nborder: 1px solid #ff3ea5aa;'
    },
    'directory': {
      label: '目录与索引界面', en: 'Directory Index', family: '界面', renderer: 'console', variant: 'directory',
      palette: ['#0d0f12', '#c8f169', '#f2a36b', '#f0f2f4', '#59626a'],
      note: '搜索优先 / 分类标签 / 密集列表行',
      tags: ['目录', '搜索', '列表'],
      css: 'background: #0d0f12;\ncolor: #f0f2f4;\nfont-family: Inter, system-ui, sans-serif;\nborder: 1px solid #ffffff14;\nborder-radius: 12px;\nbox-shadow: 0 24px 60px #0008;'
    },
    'bento': {
      label: 'Bento 网格', en: 'Bento Grid', family: '界面', renderer: 'console', variant: 'bento',
      palette: ['#0e1013', '#c8f169', '#ff8a5b', '#6f8cff', '#f4f1ea'],
      note: '大小模块 / 圆角卡片 / 信息马赛克',
      tags: ['Bento', '模块', '网格'],
      css: 'display: grid;\ngrid-template-columns: 2fr 1fr 1fr;\ngrid-auto-rows: 90px;\ngap: 10px;\nbackground: #0e1013;\nborder-radius: 18px;'
    },
    'micro-ui': {
      label: '微交互界面', en: 'Micro-interaction', family: '界面', renderer: 'console', variant: 'micro',
      palette: ['#0d1014', '#c8f169', '#ff7a9c', '#7aa2ff', '#f3f5f7'],
      note: '光标焦点 / 悬浮控件 / 轻量反馈',
      tags: ['微交互', '光标', '产品'],
      css: 'background: radial-gradient(circle at 62% 46%,#c8f16933,transparent 30%),#0d1014;\ncursor: pointer;\ntransition: transform .25s cubic-bezier(.2,.8,.2,1);\nbox-shadow: 0 18px 44px #0008;'
    }
  };

  const FAMILIES = {
    '材质': { en: 'MATERIAL', color: '#f2a36b' },
    '印刷': { en: 'PRINT', color: '#ff7a8a' },
    '光学': { en: 'OPTICAL', color: '#8fb7ff' },
    '数字': { en: 'DIGITAL', color: '#7de3c3' },
    '构成': { en: 'PATTERN', color: '#f2d06b' },
    '字体': { en: 'TYPE', color: '#e8e2d4' },
    '界面': { en: 'INTERFACE', color: '#c8f169' },
    '艺术': { en: 'ART', color: '#d3a6ff' },
    '空间': { en: 'SPATIAL', color: '#8ad0ff' }
  };

  root.ATLAS_THEMES = THEMES;
  root.ATLAS_FAMILIES = FAMILIES;
  if (typeof module !== 'undefined' && module.exports) module.exports = { THEMES, FAMILIES };
})(typeof window !== 'undefined' ? window : globalThis);
