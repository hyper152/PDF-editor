# Windows 桌面版

双击项目根目录的 PDFEditor.exe。移动时请一并复制同级 WebView2Loader.dll 和 dist 文件夹。需要 Windows x64 和 Microsoft Edge WebView2 Runtime。用户数据位于 %LOCALAPPDATA%\ZhijianPDF\WebView2。

在项目根目录用 PowerShell 执行 `./desktop/build.ps1` 重新构建。需要 MinGW-w64 g++、tar.exe，首次构建会下载并校验 WebView2 SDK 1.0.2903.40 和 MuPDF 1.28.6。请先关闭正在运行的桌面版。构建会刷新根目录的程序、加载器和 dist/PDFEditor 内的资源，请在源码目录修改文件。

C++ 使用 WebView2 虚拟主机映射本地 www 资源。PDF.js 负责显示，MuPDF WebAssembly 在导出时执行删改，pdf-lib 添加编辑内容。无需 Python、Node.js 或本地 HTTP 服务。大型文档删改期间界面可能短暂停顿。

MuPDF 采用 AGPL 或商业许可。对外分发前请核实源码提供义务和其他组件的许可要求。
