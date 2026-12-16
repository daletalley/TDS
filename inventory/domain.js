/**
 * TDS Inventory business rules. Every function is pure: it takes a workspace and returns a new one.
 * Stock only changes through recordMovement, so the history always explains the count.
 */
export * from './rules/items.js';
export * from './rules/layout.js';
export * from './rules/orders.js';
export * from './rules/transfer.js';
export * from './rules/forecast.js';
export * from './rules/counting.js';
