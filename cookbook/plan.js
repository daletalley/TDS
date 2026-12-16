/** The week plan: a list of recipe ids for each date, as { '2026-12-15': ['id'] }. */
export const isoDate = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
export const addDays = (date, days) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
/** Monday to Sunday around a date. */
export const weekOf = date => { const monday = addDays(date, -((date.getDay() + 6) % 7)); return Array.from({ length: 7 }, (_, index) => addDays(monday, index)); };

export const normalizePlan = saved => (saved && typeof saved === 'object' && !Array.isArray(saved)
  ? Object.fromEntries(Object.entries(saved).filter(([day, ids]) => /^\d{4}-\d{2}-\d{2}$/.test(day) && Array.isArray(ids)).map(([day, ids]) => [day, ids.map(String)])) : null);
export const addMeal = (plan, day, recipeId) => ({ ...plan, [day]: [...new Set([...(plan[day] ?? []), recipeId])] });
export const removeMeal = (plan, day, recipeId) => {
  const { [day]: meals = [], ...others } = plan;
  const left = meals.filter(id => id !== recipeId);
  return left.length ? { ...others, [day]: left } : others;
};
export const planned = (plan, day, recipes) => (plan[day] ?? []).map(id => recipes.find(recipe => recipe.id === id)).filter(Boolean);

/** The cover recipe: what is planned for today, otherwise a different one each day. */
export function coverRecipe(recipes, plan, today) {
  const [meal] = planned(plan, isoDate(today), recipes);
  if (meal) return { recipe: meal, planned: true };
  return { recipe: recipes[Math.floor(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) / 86400000) % recipes.length], planned: false };
}
