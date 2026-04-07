/**
 * RealHand Writer - 预加载脚本
 * 在渲染进程和主进程之间建立安全的通信桥接
 */

const { contextBridge, ipcRenderer } = require('electron');

const DEFAULT_BACKEND_PORT = 3001;

// 获取后端URL
const getBackendUrl = () => `http://localhost:${process.env.PORT || DEFAULT_BACKEND_PORT}`;

async function requestApi(endpoint, options = {}) {
    const url = `${getBackendUrl()}${endpoint}`;

    try {
        const response = await fetch(url, options);
        let payload;

        try {
            payload = await response.json();
        } catch (error) {
            payload = null;
        }

        if (!response.ok) {
            return payload || { success: false, error: `请求失败: ${response.status}` };
        }

        return payload || { success: false, error: '响应解析失败' };
    } catch (error) {
        console.error('API调用失败:', error);
        return { success: false, error: error.message };
    }
}

// 暴露给渲染进程的API
contextBridge.exposeInMainWorld('electronAPI', {
    /**
     * 调用后端API
     * @param {string} endpoint - API端点 (如 '/api/render')
     * @param {Object} data - 请求数据
     * @returns {Promise<Object>} 响应结果
     */
    callApi: async (endpoint, data = {}) => {
        return requestApi(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });
    },

    /**
     * GET请求
     * @param {string} endpoint - API端点
     * @returns {Promise<Object>} 响应结果
     */
    getApi: async (endpoint) => {
        return requestApi(endpoint);
    },

    /**
     * 获取用户配置
     */
    getConfig: () => ipcRenderer.invoke('config:get'),

    /**
     * 保存用户配置
     * @param {Object} config - 配置对象
     */
    setConfig: (config) => ipcRenderer.invoke('config:set', config),

    /**
     * 获取应用版本
     */
    getVersion: () => ipcRenderer.invoke('app:getVersion'),

    /**
     * 获取后端服务URL
     */
    getBackendUrl: () => getBackendUrl(),

    /**
     * 打开外部链接
     * @param {string} url - 链接地址
     */
    openExternal: (url) => ipcRenderer.invoke('shell:openExternal', url),

    /**
     * 平台信息
     */
    platform: process.platform,

    /**
     * 监听菜单事件
     */
    onMenuExport: (callback) => {
        ipcRenderer.on('menu:export', callback);
    }
});
