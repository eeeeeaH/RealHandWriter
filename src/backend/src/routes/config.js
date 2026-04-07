/**
 * 配置API路由
 * GET /api/config - 获取配置
 * POST /api/config - 保存配置
 */

const express = require('express');
const router = express.Router();
const configService = require('../services/config');

/**
 * GET /api/config
 * 获取当前配置
 */
router.get('/', (req, res) => {
    try {
        const config = configService.loadConfig();
        res.json({ success: true, config });
    } catch (error) {
        console.error('获取配置失败:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

/**
 * POST /api/config
 * 保存配置
 */
router.post('/', (req, res) => {
    try {
        const config = req.body;

        if (!config || typeof config !== 'object') {
            return res.status(400).json({
                success: false,
                error: '无效的配置对象'
            });
        }

        const success = configService.saveConfig(config);
        res.json({ success });
    } catch (error) {
        console.error('保存配置失败:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

/**
 * POST /api/config/reset
 * 重置为默认配置
 */
router.post('/reset', (req, res) => {
    try {
        configService.resetConfig();
        res.json({ success: true });
    } catch (error) {
        console.error('重置配置失败:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

module.exports = router;
