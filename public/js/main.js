import { boot } from './core.js';
import { registerStore } from './store.js';
import { registerSales } from './staff/sales.js';
import { registerOps } from './staff/ops.js';
import { registerPlanning } from './staff/planning.js';
import { registerInsight } from './staff/insight.js';
import { registerWorkspace } from './staff/workspace.js';

registerStore();
registerSales();
registerOps();
registerPlanning();
registerInsight();
registerWorkspace();
boot();
