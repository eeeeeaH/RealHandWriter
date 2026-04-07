# RealHand Writer - 真实手写模拟器

[![Star Count](https://img.shields.io/github/stars/eeeeeaH/RealHandWriter?style=social)](https://github.com/eeeeeaH/RealHandWriter/stargazers)
[![License](https://img.shields.io/github/license/eeeeeaH/RealHandWriter)](https://github.com/eeeeeaH/RealHandWriter/blob/master/LICENSE)

一个逼真的手写模拟器，支持多种字体、笔触效果，可用于生成手写风格的文档、图片等。

![RealHand Writer](screenshots/main.png)

## 功能特点

- 🎨 多种手写字体选择
- ✏️ 可调节笔触粗细和颜色
- 📷 支持导出为 PNG 图片
- 📦 支持批量导出
- 🎯 真实的笔触压感模拟
- 🌈 自定义背景颜色/纹理
- 💾 作品保存和加载

## 项目结构

```
RealHandWriter/
├── src/
│   ├── backend/              # 后端服务
│   │   ├── fonts/           # 手写字体文件
│   │   └── src/
│   │       ├── models/      # 数据模型
│   │       ├── routes/      # API 路由
│   │       ├── services/    # 业务逻辑
│   │       └── utils/       # 工具函数
│   ├── main/                # Electron 主进程
│   ├── preload/             # 预加载脚本
│   └── renderer/            # 渲染进程 (前端)
│       ├── assets/
│       │   ├── backgrounds/ # 背景纹理
│       │   ├── fonts/       # 前端字体
│       │   └── smudge/      # 涂抹纹理
│       ├── css/             # 样式文件
│       └── js/              # JavaScript 脚本
├── public/                   # 静态资源
├── scripts/                  # 构建脚本
├── config/                   # 配置文件
├── package.json              # 项目配置
└── README.md                 # 项目文档
```

## 技术栈

- **前端**: HTML5 Canvas, JavaScript, CSS3
- **后端**: Node.js, Express
- **桌面应用**: Electron
- **打包工具**: electron-builder, NSIS

## 安装

### 方式一：下载安装包（推荐）

下载 [RealHandWriter-Setup.exe](https://github.com/eeeeeaH/RealHandWriter/releases/latest) 安装包进行安装。

### 方式二：从源码运行

```bash
# 克隆项目
git clone https://github.com/eeeeeaH/RealHandWriter.git
cd RealHandWriter

# 安装依赖
npm install

# 运行开发模式
npm run dev

# 构建打包
npm run build
```

## 使用说明

1. 启动应用程序
2. 选择喜欢的字体
3. 调整笔触粗细和颜色
4. 在画布上书写或绘制
5. 完成后导出为 PNG 图片（支持批量导出）

## 开发

```bash
# 启动后端服务
npm run server

# 启动前端渲染服务
npm run renderer

# 启动开发模式（Electron）
npm run dev

# 打包为安装包
npm run build
```

## 构建安装包

构建后的安装包位于 `dist/` 目录下：

- `RealHandWriter-Setup.exe` - Windows 安装包
- `win-unpacked/` - 便携版（无需安装）

## 许可证

本项目基于 [MIT License](LICENSE) 开源。

## Star History

[![Star History Chart](https://api.star-history.com/svg?repos=eeeeeaH/RealHandWriter&type=Date)](https://star-history.com/#eeeeeaH/RealHandWriter&Date)

---

**⭐ 如果这个项目对你有帮助，欢迎 star！**
