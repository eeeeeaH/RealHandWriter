/**
 * RealHand Writer - 后端服务
 * 核心渲染逻辑、字体加载、字符映射（受保护区域）
 */

const express = require('express');
const cors = require('cors');
const path = require('path');

const renderRoute = require('./routes/render');
const fontRoute = require('./routes/font');
const exportRoute = require('./routes/export');
const configRoute = require('./routes/config');

const app = express();
const PORT = process.env.PORT || 3001;

// 中间件
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// 静态文件服务（字体目录受保护，不直接暴露）
const fontsDir = path.join(__dirname, '../fonts');
const assetsDir = path.join(__dirname, '../../renderer/assets');

// 背景图片和涂改痕迹素材（前端可访问）
app.use('/assets/backgrounds', express.static(path.join(assetsDir, 'backgrounds')));
app.use('/assets/smudge', express.static(path.join(assetsDir, 'smudge')));

// API路由
app.use('/api/render', renderRoute);
app.use('/api/font', fontRoute);
app.use('/api/export', exportRoute);
app.use('/api/config', configRoute);

// 健康检查
app.get('/api/health', (req, res) => {
    res.json({
        status: 'ok',
        version: require('../../../package.json').version,
        timestamp: new Date().toISOString()
    });
});

// 后端服务信息
app.get('/api/info', (req, res) => {
    res.json({
        name: 'RealHand Writer Backend',
        version: require('../../../package.json').version,
        renderer: path.join(__dirname, '../../renderer')
    });
});

// 错误处理
app.use((err, req, res, next) => {
    console.error('后端错误:', err);
    res.status(500).json({
        success: false,
        error: err.message || '服务器内部错误'
    });
});

// 启动服务
app.listen(PORT, () => {
    console.log(`RealHand Writer 后端服务已启动`);
    console.log(`监听端口: http://localhost:${PORT}`);
    console.log(`字体目录: ${fontsDir}`);
    console.log(`静态资源: ${assetsDir}`);
});

module.exports = app;
