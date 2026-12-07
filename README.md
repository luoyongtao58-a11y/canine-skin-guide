# 犬只皮肤评估与犬动作工作台

这个仓库有两项工具。皮肤评估页用于抽查照片、对照 S0／S1／S2 和记录待确认的问题。犬动作工作台是 Windows 上的 Microsoft Edge 扩展，用于在团队标注平台切换片段和打标签。

## 犬只皮肤评估

- 按躯干、腹部、头部、耳朵看样本。点开大图，可放大观察标注位置。
- 按抽样、判级、记录结果的顺序做检查。拿不准的图可以记进「问题清单」，再下载为 CSV。

[在线打开部位对照](https://luoyongtao58-a11y.github.io/canine-skin-guide/skin.html#grading)

离线查看时，在 GitHub 仓库点 **Code → Download ZIP**，完整解压后双击 `skin.html`。让 `skin.html` 和 `assets` 文件夹留在同一目录，照片和标注才能一起加载。自己填写的问题和修改的观察点保存在当前浏览器。

## 犬动作工作台

双列表 1.0.18.2 版支持用 `A`／`D` 切换已标注片段，用 `←`／`→` 切换疑似片段，用 `X` 将当前片段标为「静止/休息」。

在 Windows 上下载并解压工作台 ZIP，按包内《安装说明.txt》在本机填写团队站点地址。用 Node.js 生成 `dist` 文件夹，再到 Edge 扩展页加载。

[打开工作台下载页](https://luoyongtao58-a11y.github.io/canine-skin-guide/dog-workbench.html)
