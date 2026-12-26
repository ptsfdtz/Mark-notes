# Mark Notes

本地桌面笔记，基于 Electron、React 和 TypeScript。支持标题和正文搜索、置顶、自动保存、Markdown 纯文本导出与回收站恢复。应用无登录和云同步步骤。

## 使用

Windows x64 免安装包需要完整解压到新文件夹。保留其中的 DLL、资源和许可文件，按下表选择程序。

| 版本 | 启动程序 | 默认笔记库目录 |
| --- | --- | --- |
| 独立试用版 | `mark-notes-preview.exe` | `%APPDATA%\mark-notes-preview` |
| 常规版 | `mark-notes.exe` | `%APPDATA%\mark-notes` |

首次试用时会打开独立的空白笔记库。两个版本各自保存笔记和备份，互不自动迁移。删除解压文件夹后仍会保留本地笔记。请在升级常规版前关闭旧版并备份相应目录。

点击侧栏的加号新建笔记。输入标题后按回车即可编辑正文。停止输入约半秒后，应用将最新修改保存到本机。关闭窗口前会等待保存完成。将笔记移至回收站后仍可查看、导出和恢复。

| 操作 | Windows / Linux | macOS |
| --- | --- | --- |
| 新建 | Ctrl + N | ⌘ + N |
| 立即保存 | Ctrl + S | ⌘ + S |
| 搜索 | Ctrl + F | ⌘ + F |

## 数据与恢复

主进程在 Electron 的 `userData` 目录读写 `notes-v1.json`，每次更新时将上一版保存在 `notes-v1.json.bak`。回收站内容也保存在笔记库中。文件为本地明文，备份只保留一版。导出按钮按标题生成 `.md` 文件，内容为原始正文。

保存失败时可重试，或先导出尚未保存的笔记再放弃修改。若笔记库损坏，先关闭应用并将两个文件复制到其他位置。确认备份有效后，保留损坏的原件，把备份的副本改名为 `notes-v1.json` 再重新打开应用。

## 开发

建议使用 Node.js 24 和 pnpm 10。依赖安装后通过 Electron 启动应用，直接打开 HTML 无法访问本地笔记库。

```sh
pnpm install --frozen-lockfile
pnpm dev
pnpm test
pnpm build
```

`pnpm test` 使用隔离的临时目录验证保存、备份、冲突、回收站和搜索。生产构建先检查主进程、预加载和渲染进程的类型，再生成 `out/`。

运行 `pnpm build:win:preview` 在 `dist/preview/` 创建独立试用版的 Windows x64 免安装压缩包。常规版沿用 `pnpm build:win:zip` 和 `pnpm build:win`，分别创建免安装压缩包和安装包。更新运行依赖时请同步核对 `build/THIRD-PARTY-NOTICES.txt` 中的许可信息。
