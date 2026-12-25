# PDF Editor / PDF 编辑器

On Windows x64, launch PDFEditor.exe from the project root. Keep WebView2Loader.dll and dist alongside it. The browser version uses a local Python service.

本地 PDF 编辑器，支持整页修改原文、添加文字和插入图片。Windows 桌面版双击根目录的 PDFEditor.exe 启动，需保留同级 WebView2Loader.dll 和 dist 文件夹。详见[桌面版说明](desktop/README.md)。下方 Python 启动步骤仅适用于浏览器版。

[中文说明](#中文说明) · [English](#english)

## 中文说明

### 功能

- 打开本地 PDF，支持拖入文件和多页切换。
- 添加中文或英文文字，调整字体、字号、颜色和加粗，支持换行。
- 插入 PNG、JPG、WebP 图片，拖动定位、等比例缩放及调整不透明度。
- 整页编辑可识别的原文，支持跨行选择、删除和粘贴，也可单独修改一行。
- 拖动绘制白色遮盖区域。
- 复制、删除和移动对象，支持撤销、重做及页面缩放。
- 保存 JSON 草稿，恢复原 PDF 和可继续编辑的对象。
- 导出为新的 PDF，原文件保持不变。

### 环境要求

- Python 3.13，推荐使用独立 Conda 环境。
- 现代桌面浏览器，如 Edge、Chrome 或 Firefox。
- 本机服务使用 PyMuPDF，依赖见 requirements.txt。
- 前端运行依赖已包含在 `vendor/`，正常使用不需要 Node.js、npm 或联网。

### 安装与启动

在项目目录中执行：

```bash
conda create -n PDFeditor python=3.13 pip -y
conda activate PDFeditor
python -m pip install -r requirements.txt
python server.py --open
```

已有 `PDFeditor` 环境时，直接激活并运行最后两条命令即可。

默认地址为 **http://127.0.0.1:8765**。`--open` 会自动打开默认浏览器。关闭服务时，在终端按 `Ctrl+C`。

端口被占用时：

```bash
python server.py --port 8766 --open
```

Windows 用户也可以使用自行配置的本地 `.cmd` 启动器：先激活 Conda 环境，再执行 `python server.py --open`。启动器属于机器相关配置，默认不纳入 Git。

建议通过本地服务访问，不要直接双击 `index.html`，以避免浏览器对本地文件和 Worker 的限制。

### 使用方法

1. 点击「打开 PDF 文件」或将 PDF 拖到工作区。
2. 选择「添加文字」，点击纸面，在右侧输入内容并调整样式。
3. 选择「插入图片」，拖动图片定位，通过右下角控制点缩放。
4. 选择「整页编辑」，跨行修改或清空文字后点「应用修改」。单处修改可用「修改原文」，清空内容即可删除。撤销可恢复原文。
5. 使用「保存草稿」保留可编辑状态；之后通过「恢复草稿」继续修改。
6. 点击「导出 PDF」，首次选择保存目录。导出保留原文件名；目录内存在同名文件时，依次使用 `文件名_1.pdf`、`文件名_2.pdf`，避免覆盖。本次页面会记住选择的目录，刷新后可重新选择。

目录保存适用于支持 File System Access API 的 Edge / Chrome。不支持该接口的浏览器会使用原文件名普通下载，重名规则由浏览器决定，无法保证 `_1` 后缀。

图片可拖入已打开的 PDF 工作区。双击文字对象可快速聚焦右侧文字输入框。

### 快捷键

快捷键在未编辑输入框时生效。

| 快捷键 | 操作 |
| --- | --- |
| `V` | 选择 / 移动 |
| `T` | 添加文字 |
| `I` | 插入图片 |
| `Ctrl+Z` | 撤销 |
| `Ctrl+Y` / `Ctrl+Shift+Z` | 重做 |
| `Ctrl+S` | 保存草稿 |
| `Ctrl+V` | 将剪贴板图片或文字插入当前页（输入框内正常粘贴） |
| `Delete` / `Backspace` | 删除选中对象 |
| 方向键 | 移动选中对象 1 pt |
| `Shift` + 方向键 | 移动选中对象 10 pt |
| `Esc` | 取消选择并切换到选择工具 |

### 编辑与导出限制

- 导出时移除修改区域的底层原文。整页编辑按原行定位，删除可能留下空行，额外行从末行继续，不自动跨页。多栏、旋转、密排行请检查结果。白色遮盖不保证清除批注、附件、表单、元数据及其他隐藏信息。
- **新增文字导出为高清透明图片图层。** 原 PDF 页面会保留，新增文字和图片固定到页面上；新增文字不作为可搜索的文本导出。
- 如需继续编辑新增对象，请保存 JSON 草稿。仅重新打开导出的 PDF，无法恢复这些对象的编辑状态。
- 扫描版 PDF 可以添加文字和图片，但不提供 OCR，无法点击识别扫描图片中的原文。
- 当前不提供密码输入、数字签名或底层 PDF 文本重排功能。插入签名图片不等同于数字签名。
- 字体使用本机字体，不同系统可能显示不同；中文字体选项主要适配 Windows。
- 草稿包含原 PDF 与插入的图片，可能较大，也可能包含文档中的敏感内容，请自行妥善保存。

### 隐私与本地运行

涉及原文修改或白色遮盖时，浏览器将 PDF 和区域坐标提交到本机回环地址的 /redact 接口，在内存中处理。请使用本机 server.py 打开的页面。原件及 JSON 草稿仍包含原文。

Python 服务仅绑定 `127.0.0.1`，用于提供项目静态资源。不要把个人文件放进项目目录，也不要将该开发服务器直接用于公网部署。

### 项目结构

```text
PDF-editor/
├── index.html          # 页面结构
├── style.css           # 界面样式
├── app.js              # PDF 渲染、编辑与导出
├── server.py           # 本机静态文件与 PDF 删改服务
├── requirements.txt    # Python 依赖说明
├── package.json        # 开发与测试依赖
├── package-lock.json   # npm 依赖锁定
├── verify.cjs          # 浏览器回归验证
└── vendor/             # 离线 PDF.js、pdf-lib、CMap 与字体资源
```

### 开发验证

正常使用无需安装 npm 依赖。运行浏览器回归验证时，需要 Node.js、npm 和已安装的 Microsoft Edge：

```bash
npm ci
python server.py
```

在另一个终端执行：

```bash
node verify.cjs
```

验证脚本使用运行时生成的通用 PDF，覆盖文字填写、图片插入、撤销重做、草稿恢复、原文覆盖和 PDF 导出。默认测试地址为 `http://127.0.0.1:8765`。

### 第三方组件

- PDF.js 3.11.174：渲染 PDF、读取文字位置，采用 Apache-2.0 许可。
- pdf-lib 1.17.1：将编辑内容写入导出的 PDF，采用 MIT 许可。
- Playwright：浏览器自动化验证，仅用于开发测试。

再分发第三方组件时，请保留其适用的许可与版权声明。

## English

### Features

- Open local PDFs, drag and drop files, and navigate multiple pages.
- Add Chinese or English text with multiline support, font selection, size, color, and bold styling.
- Insert PNG, JPG, and WebP images; move, resize proportionally, and adjust opacity.
- Edit recognized text across the page or replace a single line.
- Draw white cover rectangles.
- Move, duplicate, and delete objects; undo, redo, and zoom the page.
- Save and restore JSON drafts containing the original PDF and editable objects.
- Export a new PDF while leaving the original file unchanged.

### Requirements

- Python 3.13; a dedicated Conda environment is recommended.
- A modern desktop browser such as Edge, Chrome, or Firefox.
- The local Python service requires PyMuPDF (see requirements.txt).
- Runtime frontend dependencies are bundled in `vendor/`. Node.js, npm, and an internet connection are not required for normal use.

### Setup and launch

Run the following commands from the project directory:

```bash
conda create -n PDFeditor python=3.13 pip -y
conda activate PDFeditor
python -m pip install -r requirements.txt
python server.py --open
```

If the environment already exists, activate it and run the last two commands.

The default URL is **http://127.0.0.1:8765**. The `--open` option launches your default browser. Press `Ctrl+C` in the terminal to stop the server.

To use a different port:

```bash
python server.py --port 8766 --open
```

On Windows, an optional machine-specific `.cmd` launcher can activate the Conda environment and run `python server.py --open`. The local launcher is excluded from Git.

Use the local server instead of opening `index.html` directly to avoid browser restrictions on local files and Workers.

### Usage

1. Click the open-file button or drop a PDF into the workspace.
2. Select the text tool, click the page, and enter text in the properties panel.
3. Insert an image, drag it into position, and resize it with the bottom-right handle.
4. To replace recognizable original text, select the replacement tool, click the text, and enter new content.
5. Save a draft to preserve editable objects, and restore it when you want to continue.
6. Export the result and choose an output directory on the first export. The original filename is retained. If it already exists, the editor tries `filename_1.pdf`, `filename_2.pdf`, and so on without overwriting existing files. The directory is remembered until the page is reloaded.

Directory saving requires the File System Access API, supported by Edge / Chrome. Other browsers fall back to a regular download with the original filename; duplicate naming is then controlled by the browser and the `_1` suffix cannot be guaranteed.

You can also drop an image into an open document. Double-clicking a text object focuses its text field. The current application interface is in Simplified Chinese.

### Keyboard shortcuts

Shortcuts apply when an input field is not being edited.

| Shortcut | Action |
| --- | --- |
| `V` | Select / move |
| `T` | Add text |
| `I` | Insert an image |
| `Ctrl+Z` | Undo |
| `Ctrl+Y` / `Ctrl+Shift+Z` | Redo |
| `Ctrl+S` | Save a draft |
| `Ctrl+V` | Insert clipboard images or text into the current page (normal paste inside input fields) |
| `Delete` / `Backspace` | Delete the selected object |
| Arrow keys | Move the selected object by 1 pt |
| `Shift` + arrow keys | Move the selected object by 10 pt |
| `Esc` | Deselect and switch to the selection tool |

### Editing and export limitations

- Export removes underlying text in edited regions. Page editing uses fixed line positions. Check dense or complex layouts. This does not sanitize metadata, attachments, annotations or forms.
- **Added text is exported as high-resolution transparent image layers.** Original PDF pages are retained, while new objects are fixed onto the page. Added text is not exported as searchable text.
- Save a JSON draft if you need to edit added objects later. Reopening only the exported PDF does not restore their editable state.
- Scanned PDFs support text and image overlays, but OCR is not included. Original text in scanned images cannot be selected for replacement.
- Password entry, digital signatures, and low-level PDF text reflow are not provided. An inserted signature image is not a digital signature.
- Fonts come from the local system and may differ across platforms. Chinese font choices primarily target Windows.
- Drafts contain the original PDF and inserted images. They may be large and may contain sensitive document content; store them appropriately.

### Privacy and local operation

For replacements and whiteouts the browser sends the PDF and coordinates to /redact on the local loopback server for in-memory processing. The original and JSON drafts retain the source text.

The Python server binds only to `127.0.0.1` and serves project assets. Do not place personal files in the project directory or expose this development server directly to the public internet.

### Project structure

```text
PDF-editor/
├── index.html          # Page structure
├── style.css           # Interface styles
├── app.js              # Rendering, editing, and export
├── server.py           # Local file and PDF redaction service
├── requirements.txt    # Python dependency notes
├── package.json        # Development and test dependencies
├── package-lock.json   # Locked npm dependencies
├── verify.cjs          # Browser regression verification
└── vendor/             # Offline PDF.js, pdf-lib, CMaps, and fonts
```

### Development verification

Normal use does not require npm packages. Browser verification requires Node.js, npm, and an installed Microsoft Edge browser:

```bash
npm ci
python server.py
```

In another terminal, run:

```bash
node verify.cjs
```

The script generates a generic sample PDF at runtime and verifies text entry, image insertion, undo/redo, draft restoration, visual text replacement, and PDF export. Its default target is `http://127.0.0.1:8765`.

### Third-party components

- PDF.js 3.11.174: PDF rendering and text positioning; Apache-2.0 license.
- pdf-lib 1.17.1: PDF export with added objects; MIT license.
- Playwright: browser automation for development verification only.

Preserve applicable third-party licenses and copyright notices when redistributing these components.
