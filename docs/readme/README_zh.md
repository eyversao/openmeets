<a id="readme-top"></a>

<div align="center">

<img src="media/banner-zh.png" alt="OpenMeets 横幅：力量举比赛，实时、开源。杠铃加载到 215 公斤，三盏白灯亮起，新纪录。" width="100%">

<br><br>

<a href="../../README.md#readme-top"><img src="https://img.shields.io/badge/English-111111?style=for-the-badge" alt="English" height="30"></a>&nbsp;
<a href="README_es.md#readme-top"><img src="https://img.shields.io/badge/Espa%C3%B1ol-111111?style=for-the-badge" alt="Español" height="30"></a>&nbsp;
<a href="#readme-top"><img src="https://img.shields.io/badge/%E7%AE%80%E4%BD%93%E4%B8%AD%E6%96%87-1F3A5F?style=for-the-badge" alt="简体中文" height="30"></a>

<br><br>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../../marca/logotipo-blanco.svg">
  <img src="../../marca/logotipo-horizontal.svg" alt="OpenMeets" height="56">
</picture>

### 一台记录台电脑，就能实时运行一场力量举比赛。

**免费、开源。可以直接在网页上使用，也可以装在比赛场馆的电脑上，全程不需要互联网。**

[![版本 1.2.0](https://img.shields.io/badge/%E7%89%88%E6%9C%AC-1.3.0-1F3A5F)](../../CHANGELOG.md)
[![许可证: MIT](https://img.shields.io/badge/%E8%AE%B8%E5%8F%AF%E8%AF%81-MIT-111111)](../../LICENSE)
[![在线试用](https://img.shields.io/badge/%E5%9C%A8%E7%BA%BF%E8%AF%95%E7%94%A8-openmeets.web.app-1F3A5F)](https://openmeets.web.app)
[![Windows 安装程序](https://img.shields.io/badge/Windows-OpenMeets--Setup.exe-111111?logo=windows&logoColor=white)](https://github.com/eyversao/openmeets/releases/latest)
[![Rust 服务器](https://img.shields.io/badge/%E6%9C%8D%E5%8A%A1%E5%99%A8-Rust-111111?logo=rust&logoColor=white)](#工作原理)
[![离线可用](https://img.shields.io/badge/%E7%A6%BB%E7%BA%BF-%E5%8F%AF%E7%94%A8-1F3A5F)](#开始使用)

[开始使用](#开始使用) · [为什么选择 OpenMeets](#为什么选择-openmeets) · [功能](#功能) · [联合会](#联合会) · [开发](#开发) · [常见问题](#常见问题) · [文档（西班牙语）](../index.html)

<br>

<img src="media/openmeets-zh.gif" alt="OpenMeets 实时比分板：杠铃片加载到 215 公斤，运动员完成深蹲，三盏白灯亮起并显示“成功”，运动员升到排名第一，“新纪录”卡片闪烁。" width="100%">

</div>

---

## OpenMeets 是什么

一台电脑负责记录台。三位裁判用手机投票，灯光会在同一时刻出现在台上大屏、直播叠加层和场内每一部手机上。运动员、教练和观众用自己的手机就能实时跟进比赛。

**1.2.0** 版把它变成了完整的比赛日系统：按阶段和岗位组织比赛，台上大屏和直播几乎自动运行，教练可以用手机申报重量，比赛结束后自动生成官方 PDF 成绩报告。

<p align="center">
  <img src="media/pantalla-tarima.png" alt="台上大屏：运动员、各次试举、杠铃片配置、倒计时、争冠或上领奖台所需重量，以及预计结束时间。" width="100%">
</p>

## 为什么选择 OpenMeets

OpenMeets 不想包打天下。它为这样的组织者而做：**记录台要可靠，直播要好看，Wi-Fi 一断也不慌。** 以下是截至 2026 年 12 月的客观对比。

| | **OpenMeets** | **Excel + 投影** |
| --- | --- | --- |
| 场馆无网络也能用 | 可以（Windows 应用） | 可以 |
| 源代码 | 开源，MIT | 不适用 |
| 裁判用手机投票，灯光同时亮起 | 支持，另支持蓝牙和 USB 遥控器 | 不支持 |
| 内置联合会规则 | IPF、IPL、USPA、WRPF、WPC、USAPL 及通用配置 | 手工 |
| OBS 直播叠加层 | 两种设计、自动切换场景、控制 OBS | 手工 |
| 摄像头即时回放 | 支持 | 不支持 |
| 教练用手机申报试举重量 | 支持，由记录台批准 | 不支持 |
| 官方 PDF 成绩报告 | 自动生成 | 手工 |
| 工作人员岗位（PIN 或二维码） | 支持 | 不支持 |
| 应用提供西班牙语和英语 | 是 | 视情况 |
| 成熟度和用户规模 | **新，规模小** | 人人熟悉 |

LiftingCast 目前领先之处：它经过多年比赛检验，社区庞大，面向观众的手机体验也很成熟。如果你已经在用它，而且场馆网络良好，可能没有必要更换。OpenMeets 适合这些情况：你想完全掌控软件、需要离线运行、想在记录台使用西班牙语，或想自定义直播画面。

<p align="right"><a href="#readme-top">↑ 回到顶部</a></p>

## 开始使用

OpenMeets 有两种用法。应用相同，区别只在于比赛数据存放的位置。

| | 网页版 | Windows 应用 |
| --- | --- | --- |
| **安装** | 无需安装 | `OpenMeets-Setup.exe` 或 `OpenMeets-Portable.exe` |
| **场馆是否需要网络** | 需要 | 不需要 |
| **账号** | 组织比赛时用 Google 登录 | 无需账号 |
| **适合** | 试用、小型比赛、Wi-Fi 良好的比赛 | 在体育馆举办的正式比赛日 |

### 网页版

打开 [openmeets.web.app](https://openmeets.web.app)，用 Google 账号登录即可创建比赛。裁判、大屏和观众只需打开你分享的链接，永远不需要账号。观众只有想关注运动员或点“赞”时才需要登录，主办者的账号也不会出现在公开页面上。

### 在比赛场馆（Windows 应用）

1. 从[最新发布](https://github.com/eyversao/openmeets/releases/latest)下载 `OpenMeets-Setup.exe`（安装程序，无需管理员权限）或 `OpenMeets-Portable.exe`（免安装，可直接在 U 盘上运行）。
2. 运行它。安装向导会依次带你完成许可协议、安装文件夹和快捷方式。
3. 在记录台电脑上打开 OpenMeets。它会显示手机应当访问的地址和组织者 PIN。
4. 让裁判的手机、台上大屏和想要关注比赛的人都连上同一个 Wi-Fi。如果场馆没有 Wi-Fi，就打开笔记本的热点，或使用手机热点。

首次运行时 Windows 会询问防火墙：请允许**专用网络**，手机才能连接。其余步骤见[快速指南](../guia-rapida.html)。

### 局域网或在线

- **局域网：** 一切都在记录台电脑上运行，手机和大屏访问它的地址。除非你选择发布，否则数据不会离开场馆。
- **在线：** openmeets.web.app 是部署在 Firebase Hosting 上的静态文件，后端是 Firestore。中间没有我们自己的服务器，每个 Google 账号只拥有自己创建的比赛。你也可以部署到自己的 Firebase 项目。

## 工作原理

```mermaid
flowchart LR
  M["记录台电脑<br/>OpenMeets 服务器"] -- Wi-Fi --> J["3 位裁判<br/>手机"]
  J -- 白灯 / 红灯 --> M
  M --> S["台上大屏<br/>+ 直播叠加层"]
  M --> P["运动员、教练<br/>和观众"]
  M --> O["OBS：场景、<br/>回放、社交卡片"]
```

服务器是一个单独的 Rust 可执行文件，网页应用就内置在里面，所以普通笔记本也能为场馆里所有手机提供服务。比赛数据以纯 JSON 文件保存在这台电脑上，应用无需联网即可打开。

## 功能

### 1.3.0 新增：操作更快

- **命令面板**（Ctrl/⌘+K 或 `/`）：搜索选手、比赛和页面，并用简短的文字快速修改，支持预览和撤销，例如 `rack andrés 13`、`intento 2 juan 220` 或 `grupo B`。
- **键盘快捷键**：`g` 加一个字母切换页面，`?` 查看当前页面的快捷键。
- **总览面板**：组织者一眼看到整场比赛，各平台实时状态，以及可直接编辑的选手与试举表格。
- **热身区** 参照 LiftingCast 直播样式：出场顺序、带倒计时的组别队列和关注卡片。
- **手机与电脑**：手机底部导航、44 像素触控目标，大屏幕使用更宽的布局。


### 赛前：按阶段和岗位组织

组织者按四个阶段推进（**准备、岗位、监督、收尾**），不再面对一长串标签页。在**岗位**里，每位工作人员都有自己的工位，可以用链接、**PIN** 或**二维码**进入：称重、记录台、裁判、加片员、热身区和直播。每个人在手机上只看到自己需要的内容。

<p align="center">
  <img src="media/puestos.png" alt="组织比赛，岗位：每个工位一张卡片（称重、记录台、裁判、加片员、热身区、直播），带有“在此打开”“发送到手机”和“创建访问”按钮。" width="100%">
</p>

- **报名和称重**都在 OpenMeets 里完成，不用电子表格。称重时可签到，为运动员和教练提供**二维码证件**，称重环节还会建议更换体重级别。
- **联合会配置、装备和项目。** 无护具、护膝缠带、单层装备和多层装备；全能（深蹲、卧推、硬拉）、单项卧推、单项硬拉和推拉。按规则使用 20 或 25 公斤杠铃，并配有卡箍。
- **比赛日日程：** 场次、带建议分组的组别、退赛和未到场运动员，以及每个组别的预计开始时间。
- **奖项分组：** 每位运动员可属于多个分组，可自动生成，含大师组年龄系数，支持导入和导出 LiftingCast CSV。
- **规则检查器：** 开赛前按联合会配置检查比赛设置。

<p align="center">
  <img src="media/puestos-claro.png" alt="同一个“岗位”界面的浅色主题。" width="80%">
</p>

### 记录台

- **记录台控制：** 倒计时钟、杠铃重量和杠铃片配置、出场顺序、试举和成绩，每个操作都可**撤销**。
- **台上设置**（“Ajustes de tarima”）可在多个记录台之间同步，记录台一键批准教练的申报。
- 因加片失误的**额外试举**、破纪录的**第 4 次试举**、仲裁推翻判罚，以及运动员上领奖台所需的重量。
- **裁判**用手机或蓝牙、USB 遥控器投票。三人都投票后灯光才会显示。批准方式可选开放、由记录台批准或 6 位数字码。

<p align="center">
  <img src="media/mesa.png" alt="记录台：运动员在台上，162.5 公斤，三位裁判、杠铃片配置、计时器和出场顺序。" width="100%">
</p>

### 热身区

- 为每位运动员设置**深蹲架和卧推架（comborack）**，用矢量图展示保险臂位置和架子高度。只有深蹲时才会收起架子。
- 公开的热身屏显示谁将上场、何时上场；直播**浮动窗口**可以拖动、缩放、停靠或最小化。

<p align="center">
  <img src="media/calentamiento-racks.png" alt="热身：每位运动员的架子高度和 comborack 位置，共有五种矢量图选项。" width="100%">
  <img src="media/calentamiento-envivo.png" alt="热身屏幕与可拖动的直播小窗口。" width="100%">
</p>

### 台上大屏与直播

- **全新的台上大屏：** 精确到十分之一秒的时钟、争冠或上领奖台所需的“需要 X 公斤”、后续出场运动员和预计时间。
- **直播 HUD v3** 采用液态玻璃风格；**HUD v2“夜间电视”**（在地址后加 `&v=2`）有居中的运动员卡片和照片、带动画的**领奖台争夺**，以及**每个组别结束后的小结**。叠加层是半透明的，镜头画面可以透出来。
- **自动制作：** 通过 WebSocket 控制 **OBS** 切换场景、**社交媒体卡片**托盘，以及带摄像头的**即时回放**。

<p align="center">
  <img src="media/hud-noche-tv.jpg" alt="“夜间电视”HUD v2 叠在健身房背景上：最佳运动员卡片，含姓名、俱乐部、GL 分数和总成绩。" width="100%">
</p>

### 运动员与教练

- **教练用手机申报：** 每位运动员或教练获得一个代码（或二维码），用来申报下一次试举重量，由记录台批准。
- **运动员头像和 Spotify 歌曲**（“音乐”岗位），用于上台时播放。
- 每位运动员都有**个人档案**，包含所有比赛、个人最好成绩，以及记录谁曾保持某项纪录的纪录表。

<p align="center">
  <img src="media/coach-movil.png" alt="手机上的教练视图：运动员姓名、下一次试举的申报重量（带加减按钮），以及头像和歌曲部分。" width="40%">
</p>

### 观众与成绩

- 每场比赛都有**公开页面**，包含实时、成绩、运动员、团队和最佳运动员，与台上大屏使用同一个实时通道。
- **关注运动员和点“赞”**需要登录（在线版），并有带声音的提醒。
- 自动生成**官方 PDF 成绩报告**，另有官方成绩表、**纪录登记表**，以及导出到 **OpenPowerlifting**。

<p align="center">
  <img src="media/pagina-publica.png" alt="深色主题的比赛公开页面：台上实时情况、后续出场运动员和日程。" width="100%">
</p>

<table>
  <tr>
    <td width="50%"><img src="media/informe-portada.png" alt="官方 PDF 报告封面。"></td>
    <td width="50%"><img src="media/informe-numeros.png" alt="PDF 报告中的“比赛数据一览”页。"></td>
  </tr>
</table>

### 全新形象

全新的视觉标识：**夜蓝与钢灰**，贯穿应用、直播、PDF 和品牌手册（[`marca/`](../../marca/LEEME.md)），并提供浅色和深色主题。

## 联合会

OpenMeets 内置各联合会的配置，包括年龄组、体重级别、纪录规则和第 4 次试举规则：**IPF、IPL、USPA、WRPF、WPC 和 USAPL**，另有通用配置。每个配置还设定了称重时间、杠铃和杠铃片，以及计分公式（GL、DOTS、Wilks）。标记为“未确认”的配置（GPC、FCLP）只是保守估计，请务必对照你所属联合会的现行规则。资料来源见 [`docs/federaciones-reglas.md`](../federaciones-reglas.md)。

## 系统要求

- **网页版：** 较新版本的 Chrome、Edge、Safari 或 Firefox。
- **Windows 应用：** 记录台电脑需要 Windows 10 或 11。手机和大屏只需要浏览器。
- 蓝牙和 USB 裁判遥控器需要桌面版 Chrome 或 Edge。控制 OBS 需要 OBS 28 或更高版本，并启用其 WebSocket。

## 开发

```bash
npm install
npm start          # 开发服务器（Node.js），地址会在终端显示
npm test           # 针对 Node 服务器运行测试
npm run nativo     # 构建 Windows 原生应用（Rust 服务器）
OPENMEETS_SERVIDOR=rust npm test   # 用 Rust 服务器运行同样的测试
```

规格说明见 [`docs/ESPECIFICACION.md`](../ESPECIFICACION.md)。[`docs/`](../index.html) 文件夹是一个静态网站（西班牙语）：安装、组织比赛、报名和称重、记录台、裁判和遥控器、台上大屏和 OBS、直播、纪录、联合会模式，以及技术说明（API 和数据模型）。在浏览器中打开 `docs/index.html`，并保持各文件夹在一起。

## 常见问题

<details>
<summary><strong>场馆需要互联网吗？</strong></summary>

用 Windows 应用就不需要。记录台电脑通过场馆的局域网提供一切服务。网页版则需要联网。
</details>

<details>
<summary><strong>裁判需要什么？</strong></summary>

一部与记录台连接同一个 Wi-Fi 的手机。如果你更喜欢实体遥控器，`mandos/` 文件夹里有 Arduino 和 ESP32 程序，可以自己制作。
</details>

<details>
<summary><strong>怎样防止陌生人投票？</strong></summary>

使用**记录台批准**模式，由记录台一键批准每位裁判的手机；或使用**代码**模式，由记录台发放 6 位数字码。更换代码后，持有旧代码的手机都会被拒之门外。
</details>

<details>
<summary><strong>我的数据在哪里？怎么备份？</strong></summary>

Windows 应用中，数据在 `%LOCALAPPDATA%\OpenMeets\datos`。复制该文件夹即可备份。卸载 OpenMeets 不会动它，除非你勾选了删除数据的选项。网页版的比赛数据保存在你的 Google 账号下。
</details>

<details>
<summary><strong>OpenMeets 与 LiftingCast 或任何联合会有关联吗？</strong></summary>

没有。它借鉴了 LiftingCast 的一些想法，但与 LiftingCast、IPF 或其他任何联合会都没有关联。
</details>

## 许可证

[MIT](../../LICENSE) © 2026 Eyver Gomez。你可以使用、复制和修改它，包括用于收费比赛。

## 作者与致谢

由 **Eyver Gomez** 制作（[@eyversao](https://instagram.com/eyversao) · [GitHub](https://github.com/eyversao)）。另见[致谢页面](../creditos.html)。

<p align="right"><a href="#readme-top">↑ 回到顶部</a></p>
