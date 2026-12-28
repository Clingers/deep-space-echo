import { createInitialState } from './state.js';

/**
 * 运行时唯一的可变状态仓库。
 * 纯逻辑（core/rules.js 等）以参数接收 state，便于单测；界面与系统模块直接 import 此单例。
 */
export const state = createInitialState();
