/**
 * 字体API路由
 * GET /api/font/list - 获取可用字体列表
 * GET /api/font/info - 获取字体详细信息
 * POST /api/font/chars - 检查字体支持的字符
 */

const express = require('express');
const router = express.Router();
const fontLoader = require('../services/fontLoader');
const charMapper = require('../services/charMapper');
const path = require('path');
const fs = require('fs');

/**
 * GET /api/font/list
 * 获取可用字体列表
 */
router.get('/list', (req, res) => {
    try {
        const fonts = fontLoader.listFonts();
        res.json({ success: true, fonts });
    } catch (error) {
        console.error('获取字体列表失败:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

/**
 * GET /api/font/info
 * 获取字体详细信息
 */
router.get('/info', (req, res) => {
    try {
        const { fontFile } = req.query;

        if (!fontFile) {
            return res.status(400).json({ success: false, error: '缺少fontFile参数' });
        }

        const info = fontLoader.getFontInfo(fontFile);
        res.json({ success: true, font: info });
    } catch (error) {
        console.error('获取字体信息失败:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

/**
 * POST /api/font/chars
 * 检查字体是否支持指定字符
 */
router.post('/chars', (req, res) => {
    try {
        const { fontFile, chars } = req.body;

        if (!fontFile || !chars) {
            return res.status(400).json({
                success: false,
                error: '缺少fontFile或chars参数'
            });
        }

        const results = {};
        for (const char of chars) {
            results[char] = fontLoader.hasChar(fontFile, char);
        }

        res.json({ success: true, results });
    } catch (error) {
        console.error('检查字符支持失败:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

/**
 * POST /api/font/find
 * 查找支持指定字符的字体
 */
router.post('/find', (req, res) => {
    try {
        const { text, fontFiles } = req.body;

        if (!text) {
            return res.status(400).json({ success: false, error: '缺少text参数' });
        }

        const fontFilesToCheck = fontFiles || fontLoader.listFonts().map(f => f.file);
        const result = charMapper.findOptimalFonts(text, fontFilesToCheck);

        res.json({ success: true, selection: result });
    } catch (error) {
        console.error('查找字体失败:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

module.exports = router;
