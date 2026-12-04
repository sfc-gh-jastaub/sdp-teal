// ═══════════════════════════════════════════════════════════════
// v5.0 W4: Plugin Registry
// Runtime plugin registration, lifecycle, and sandboxing.
// ═══════════════════════════════════════════════════════════════

import type { ComponentType } from "react";

export interface PluginCalcFunction {
  name: string;
  args: Array<{ name: string; type: "NUMBER" | "STRING" | "BOOLEAN" }>;
  returns: "NUMBER" | "STRING" | "BOOLEAN";
  serverImpl: string;
  clientImpl: (...args: unknown[]) => unknown;
}

export interface PluginComponent {
  name: string;
  component: ComponentType<Record<string, unknown>>;
  propsSchema: Record<string, unknown>;
  thumbnail: string;
  designTokens: string[];
}

export interface PluginDataSource {
  name: string;
  type: string;
  connectionConfig: Record<string, unknown>;
}

export interface PluginReport {
  name: string;
  layout: Record<string, unknown>;
}

export interface PluginAgent {
  name: string;
  persona: string;
  systemPrompt: string;
}

export interface PluginContext {
  pluginId: string;
  version: string;
}

export interface SDPPlugin {
  id: string;
  name: string;
  version: string;
  author: string;
  description: string;
  provides: {
    components?: PluginComponent[];
    calcFunctions?: PluginCalcFunction[];
    dataSources?: PluginDataSource[];
    reports?: PluginReport[];
    agents?: PluginAgent[];
  };
  onInstall?: (ctx: PluginContext) => Promise<void>;
  onUninstall?: (ctx: PluginContext) => Promise<void>;
  onActivate?: (ctx: PluginContext) => Promise<void>;
}

const pluginRegistry = new Map<string, SDPPlugin>();
const activePlugins = new Set<string>();

export function registerPlugin(plugin: SDPPlugin): void {
  if (pluginRegistry.has(plugin.id)) {
    throw new Error(`Plugin "${plugin.id}" is already registered`);
  }
  pluginRegistry.set(plugin.id, plugin);
}

export function unregisterPlugin(pluginId: string): void {
  activePlugins.delete(pluginId);
  pluginRegistry.delete(pluginId);
}

export async function activatePlugin(pluginId: string): Promise<void> {
  const plugin = pluginRegistry.get(pluginId);
  if (!plugin) throw new Error(`Plugin "${pluginId}" not found`);
  if (plugin.onActivate) {
    await plugin.onActivate({ pluginId, version: plugin.version });
  }
  activePlugins.add(pluginId);
}

export function deactivatePlugin(pluginId: string): void {
  activePlugins.delete(pluginId);
}

export function isPluginActive(pluginId: string): boolean {
  return activePlugins.has(pluginId);
}

export function getPlugin(pluginId: string): SDPPlugin | undefined {
  return pluginRegistry.get(pluginId);
}

export function getAllPlugins(): SDPPlugin[] {
  return Array.from(pluginRegistry.values());
}

export function getActivePlugins(): SDPPlugin[] {
  return Array.from(pluginRegistry.values()).filter((p) => activePlugins.has(p.id));
}

export function getPluginComponents(): PluginComponent[] {
  return getActivePlugins().flatMap((p) => p.provides.components || []);
}

export function getPluginCalcFunctions(): PluginCalcFunction[] {
  return getActivePlugins().flatMap((p) => p.provides.calcFunctions || []);
}

export function getPluginReports(): PluginReport[] {
  return getActivePlugins().flatMap((p) => p.provides.reports || []);
}

export function getPluginAgents(): PluginAgent[] {
  return getActivePlugins().flatMap((p) => p.provides.agents || []);
}
