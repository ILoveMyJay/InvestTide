// src/utils/constants.js
// 全球多市场常量与代码转换工具库 (向下兼容旧接口，集成 ticker.js)

import { parseTicker, convertTicker, INDEX_MAP as NEW_INDEX_MAP } from './ticker.js';

export const INDEX_MAP = NEW_INDEX_MAP;
export const INDEX_KEYS = ['000001', '399001', '399006', '000688', 'N225', 'KS11', 'HSI', 'NDX'];

/**
 * 将通用/多市场股票代码转换为 EastMoney secid 格式
 * @param {string} code
 * @returns {string}
 */
export function getSecId(code) {
  if (!code) return '';
  return parseTicker(code).eastmoneySecId;
}

/**
 * 将通用/多市场股票代码转换为 Yahoo Finance Ticker 格式
 * @param {string} code
 * @returns {string}
 */
export function getYahooSymbol(code) {
  if (!code) return '';
  return parseTicker(code).yahooSymbol;
}

/**
 * 获取股票干净纯代码
 * @param {string} secidOrCode
 * @returns {string}
 */
export function getCleanCode(secidOrCode) {
  if (!secidOrCode) return '';
  return parseTicker(secidOrCode).symbol;
}

export { parseTicker, convertTicker };
