export class ValidationError extends Error {
  constructor(fields) {
    super(Object.values(fields)[0]);
    this.fields = fields;
  }
}

export const DAY = 86400000;
export const newId = () => crypto.randomUUID();
export const timestamp = () => new Date().toISOString();
export const clean = (value, limit = 80) => String(value ?? '').trim().replace(/\s+/g, ' ').slice(0, limit);
export const cents = value => Math.round(value * 100) / 100;
