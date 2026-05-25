# Discord Thread Sorter

一个 Chrome 扩展，用于按点赞数排序 Discord 帖子。

## 功能特性

- 自动采集 Discord 频道中的帖子数据
- 按点赞数排序显示
- 支持多种数据来源（Search / PostData）
- 标记同时被两个接口抓取的帖子（BOTH 标签）
- 暂停/继续采集
- Debug 模式查看详细信息
- 点击帖子直接跳转

## 安装步骤

1. 下载或克隆本仓库
2. 打开 Chrome，进入 `chrome://extensions/`
3. 开启右上角「开发者模式」
4. 点击「加载已解压的扩展程序」
5. 选择本项目的文件夹

## 使用方法

1. 打开 Discord 频道页面
2. 点击浏览器工具栏的插件图标，弹出独立窗口
3. 回到 Discord 翻页加载帖子
4. 窗口自动显示排序结果，点击帖子即可跳转

## 界口说明

| 功能 | 说明 |
|------|------|
| 暂停/继续 | 暂停数据采集和自动刷新 |
| 清空 | 清除已采集的数据 |
| Debug | 展开/收起调试信息面板 |

## 来源标签

| 标签 | 说明 |
|------|------|
| SEARCH | 数据来自 search 接口 |
| POST | 数据来自 postdata 接口 |
| BOTH | 两个接口都抓到了该帖子 |

## 技术栈

- Chrome Extension Manifest V3
- Chrome Debugger API
- 原生 JavaScript

## 许可证

MIT