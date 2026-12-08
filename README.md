# 犬只皮肤评估与犬动作工作台

这个仓库有两项工具。皮肤评估页用于抽查照片、对照 S0／S1／S2 和记录待确认的问题。犬动作工作台是 Windows 上的 Microsoft Edge 扩展，用于在团队标注平台切换片段和打标签。

## 犬只皮肤评估

- 按躯干、腹部、头部、耳朵看样本。点开大图，可放大观察标注位置。
- 按抽样、判级、记录结果的顺序做检查。拿不准的图可以记进「问题清单」，再下载为 CSV。

[在线打开部位对照](https://luoyongtao58-a11y.github.io/canine-skin-guide/skin.html#grading)

离线查看时，在 GitHub 仓库点 **Code → Download ZIP**，完整解压后双击 `skin.html`。让 `skin.html` 和 `assets` 文件夹留在同一目录，照片和标注才能一起加载。自己填写的问题和修改的观察点保存在当前浏览器。

## 犬动作工作台

**双列表 1.0.18.5** 是 Windows 上的 Microsoft Edge 扩展。在团队标注平台上打开任务后，可以用键盘切片、循环看片、改标和提交。动作由标注员判断，扩展按你的操作把结果写入原工作台。

[打开工作台下载页](https://luoyongtao58-a11y.github.io/canine-skin-guide/dog-workbench.html) · [查看 1.0.18.5 源码](dog-workbench/1.0.18.5/source)

### 安装和配置

1. 准备 Microsoft Edge 和 Node.js。下载工作台 ZIP，完整解压，在包含 `manifest.json` 的目录中打开 PowerShell。
2. 首次配置时，复制一份站点配置模板。

   ```powershell
   New-Item -ItemType Directory -Force .local
   Copy-Item site.example.json .local/site.json
   ```

3. 编辑 `.local/site.json`，把 `origin` 改为团队工作台根地址。填写协议、主机和所需端口，停在根地址。保存后生成安装目录。

   ```powershell
   node scripts/build.cjs
   ```

4. 先保存网页里的标注草稿。打开 `edge://extensions/`，停用旧工作台或旧的独立标注扩展。开启「开发人员模式」，点「加载解压缩的扩展」，选择刚生成的 `dist` 文件夹。
5. 刷新团队标注平台，从任务列表进入编辑页，也可从「模型测试 → 片段 → 看/标」打开片段。面板收起时，可以在 Edge 扩展菜单点「犬动作工作台 → 显示合并面板」。

### 日常标注流程

1. **先看疑似片段。** 用 `←`／`→` 选中并循环播放疑似片段。看清动作后按对应标签键。面板提示「已选择」后，可以继续切到下一条。需要确认保存结果时，看原列表回显。
2. **再核对已标注片段。** 用 `A`／`D` 切换，或者直接点击原列表里的片段行。看错了就改标。单条通过点原行的「通过」，单条撤回按 `Q`。进入标注任务默认 3 倍速，想看细节时，可在原网页的倍速框修改后按 `Enter`。
3. **按需批量处理。** 先人工处理其他动作，再在疑似区按 `L`，将当前测试窗口和筛选中符合条件的待确认、未标注片段标为「活动」。再按 `L` 停止后续片段，已处理的条目保留。若当前选中的是已标注行，`L` 只改这一条。
4. **按需批量通过或撤销。** 检查已标注列表的当前筛选。按 `B` 从当前页开始逐条通过，看到网页回显后再继续，必要时自动翻页。`W` 按相同范围逐条撤销。再按同一个键，当前条处理结束后停止。
5. **最后提交。** 确认疑似片段处理完后，可在支持的任务编辑页按 `N`。扩展提交本条、确认并打开同项目下一条可编辑任务，随后等你继续审核。皮肤复核页用原网页的提交按钮。

### 快捷键

| 按键 | 操作 |
| --- | --- |
| `←`／`→` | 疑似片段上一条／下一条并循环播放 |
| `A`／`D` | 已标注片段上一条／下一条并循环播放 |
| `X` | 当前片段标为「静止/休息」，两列表均可使用 |
| `Z`／`C` | 抓挠·头颈耳／抓挠·躯干 |
| `T`／`R` | 甩头/抖身／抖身 |
| `S`／`Y` | 坐／仰卧 |
| `E`／`H`／`K` | 舔前肢／舔后肢／啃后肢 |
| `O`／`J`／`F` | 喝水／进食／吠叫 |
| `L` | 疑似区开始或停止一键活动。已标注区将当前条改为活动 |
| `P` | 当前片段标为「挖掘/掩埋 → 刨挖」，两列表均可使用 |
| `Q` | 撤回当前条 |
| `V` | 展开或收起已标注列表 |
| `B`／`W` | 按当前筛选批量通过／批量撤销符合条件的已标注片段，再按同键停止后续操作 |
| `N` | 提交、确认并打开同项目下一条可编辑任务 |

### 常见问题

- **找不到面板。** 确认 Edge 加载的是 `dist`，并检查当前网页的协议、主机和端口是否与本机配置一致。改过站点地址时，重新生成 `dist`，在 Edge 扩展页重新加载，再刷新任务页。
- **按键没反应。** 先退出输入框或关掉标签下拉菜单，再用 `←`／`→` 或 `A`／`D` 选中对应列表的片段。若提示旧版仍在运行，保存草稿后停用旧扩展并刷新。
- **提交被拦住。** 先处理页面提示的待确认疑似片段。若提示提交结果未确认，先核对原任务状态再操作。

### 技术实现

扩展使用 **Manifest V3、原生 JavaScript、HTML 和 CSS**。Node.js 用于在本机生成扩展，日常操作由 Edge 运行。

| 模块 | 实现 | 源码 |
| --- | --- | --- |
| 本机配置和权限 | 构建脚本校验工作台根地址，为 `dist` 写入内容脚本匹配范围和 `host_permissions`。团队地址存放在本机 `.local/site.json`。 | [`build.cjs`](dog-workbench/1.0.18.5/source/scripts/build.cjs)、[`site-config.js`](dog-workbench/1.0.18.5/source/site-config.js) |
| 面板和后台 | 内容脚本用 Shadow DOM 隔开面板与原网页的样式。扩展弹窗和 Service Worker 通过 `chrome.scripting` 在允许的站点上接入面板。 | [`shell.js`](dog-workbench/1.0.18.5/source/shell.js)、[`service-worker.js`](dog-workbench/1.0.18.5/source/service-worker.js) |
| 切片和标签 | 疑似和已标注各自维护选中行。疑似列表监听页面变化，结合片段起止时间和轨道定位当前行。标签键映射到平台的一级、二级标签，再调用原网页控件。 | [`player.js`](dog-workbench/1.0.18.5/source/player.js)、[`labeled-navigation.js`](dog-workbench/1.0.18.5/source/labeled-navigation.js)、[`workbench-shortcuts.js`](dog-workbench/1.0.18.5/source/workbench-shortcuts.js) |
| 批量标注和进度 | 一键活动先锁定符合条件的行，逐条等待原网页回显，再记录进度。进度使用 `chrome.storage.local` 和网页本地备份，并校验写入结果。 | [`review.js`](dog-workbench/1.0.18.5/source/review.js)、[`storage.js`](dog-workbench/1.0.18.5/source/storage.js) |
| 批量通过和撤销 | `B`／`W` 共用已标注列表的筛选检查、逐条回显校验和翻页流程。`B` 使用原行的「通过」，并处理可识别的单条确认框。任务或筛选变化时停止。 | [`workbench-shortcuts.js`](dog-workbench/1.0.18.5/source/workbench-shortcuts.js)、[`labeled-navigation.js`](dog-workbench/1.0.18.5/source/labeled-navigation.js) |
| 提交和跳转 | `N` 调用原网页的提交与确认控件。流程按阶段记录在 `sessionStorage`，每次点击前核对任务，防止页面跳转后重复执行。疑似片段还有待确认时，提交前会提示。 | [`flow.js`](dog-workbench/1.0.18.5/source/flow.js)、[`workbench.js`](dog-workbench/1.0.18.5/source/workbench.js)、[`suspect-gate.js`](dog-workbench/1.0.18.5/source/suspect-gate.js) |

部分疑似片段页面缺少可用的抓挠细分类控件。此时，扩展后台先核对来源站点，再让工作台页面处理当前片段，并回查标注结果。[抓挠兼容模块](dog-workbench/1.0.18.5/source/scratch-main.js)
