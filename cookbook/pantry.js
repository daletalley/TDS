/** What the app knows about food: the picture, the aisle, and what a cup weighs where that is well established. */
const AISLES = { p: 'Produce', m: 'Meat and fish', d: 'Dairy and eggs', b: 'Bakery', g: 'Pantry', s: 'Spices and baking', o: 'Everything else' };
export const aisles = Object.values(AISLES);

/** Grams in a cup of pourable things that are not close to water. */
const POURED = { honey: 340, 'maple syrup': 320, syrup: 330, molasses: 340 };

// names | aisle | drawing | grams in a US cup (or "wet" for liquids)
const CATALOGUE = `
lemon|p|lemon
lemon juice|p|lemon|wet
lime juice|p|lime|wet
lime|p|lime
orange,grapefruit,clementine|p|orange
orange juice|p|orange|wet
onion,shallot|p|onion
red onion|p|redOnion
garlic,garlic clove,clove garlic|p|garlic
garlic powder,onion powder,mustard powder|s|goldSpice
tomato,cherry tomato|p|tomato
rotel,crushed tomato,diced tomato,canned tomato,whole tomato,tomato sauce,passata|g|tinTomato
tomato paste|g|tinTomato
bell pepper,red pepper,red bell pepper|p|redPepper
green pepper,green bell pepper,poblano|p|greenPepper
jalapeno,jalapeño,chili,serrano|p|chili
banana,plantain|p|banana
parsley,cilantro,coriander leaf,chive,scallion,green onion,mint,fennel|p|herb
basil|p|basil
thyme,rosemary,dill,oregano,tarragon,sage|p|sprig
dried oregano,dried thyme,dried basil,italian seasoning,bay leaf|s|sprig
spinach,kale,lettuce,arugula,cabbage,chard,romaine,salad green,greens,bok choy,broccoli|p|greens
potato|p|potato
sweet potato,squash,pumpkin|p|sweetPotato
carrot,parsnip|p|carrot
mushroom|p|mushroom
avocado|p|avocado
apple,pear|p|apple
peach,nectarine,apricot,mango|p|peach
plum,fig|p|plum
strawberry,raspberry,cherry,cranberry,berry|p|berries
blueberry,blackberry,grape|p|blueberries
cucumber,zucchini,radish|p|cucumber
celery,celery stick|p|celery
corn|p|corn
ginger|p|ginger
pea,edamame,green bean,asparagus|p|peas
chicken,turkey,duck|m|chicken
beef,hamburger,pork,lamb,steak,bacon,sausage,ham,chorizo,pancetta,meat|m|meat
salmon,tuna,cod,fish,anchovy,trout,halibut|m|fish
shrimp,prawn|m|shrimp
egg|d|egg
egg yolk,yolk,egg white|d|egg
butter,ghee,margarine,oleo|d|butter|227
shortening,crisco,lard|g|butter|184
milk,buttermilk,cream,half-and-half|d|milk|wet
yogurt,yoghurt,sour cream,creme fraiche,crème fraîche,ricotta,cottage cheese,mascarpone|d|milk|wet
feta,goat cheese,cream cheese,halloumi,mozzarella,paneer|d|feta
cheese,cheddar,gruyere,gruyère,monterey jack|d|cheese
parmesan,pecorino,parmesan cheese|d|parmesan
bread,baguette,sourdough,toast,bun,pita,tortilla,naan,roll|b|bread
breadcrumb,panko|g|bread
spaghetti,pasta,linguine,penne,noodle,macaroni,fettuccine,rigatoni,orzo,lasagna,tagliatelle,bucatini|g|pasta
olive oil,oil,vegetable oil,canola oil,sesame oil|g|oil|wet
vinegar,soy sauce,fish sauce,worcestershire sauce,hot sauce,tamari|g|vinegar|wet
wine,white wine,red wine,sherry,beer|g|vinegar|wet
black bean|g|blackBeans
bean,white bean,chickpea,cannellini bean,lentil,navy bean|g|whiteBeans
kidney bean,pinto bean,red bean,red lentil|g|redBeans
broth,stock|g|broth|wet
water|o|water|wet
coconut milk|g|tin
tuna can,olive,caper,pickle|g|tin
rice,quinoa,couscous,farro,barley,bulgur|g|rice
white rice,long-grain rice,basmati rice|g|rice|185
oat,rolled oat,granola,muesli|g|oats|90
flour,all-purpose flour,plain flour|s|flour|120
bread flour|s|flour|120
whole wheat flour|s|flour|113
cornmeal,polenta,semolina,cornstarch,almond flour|s|flour
sugar,granulated sugar,white sugar|s|sugar|198
brown sugar|s|brownSpice|213
powdered sugar,confectioners sugar,icing sugar|s|flour|113
salt,sea salt,kosher salt|s|salt
baking powder,baking soda,yeast,dry yeast|s|salt
taco seasoning,seasoning,dressing mix,soup mix,spice mix|s|paprika
black pepper,peppercorn,pepper|s|pepper
paprika,smoked paprika,cayenne,chili powder|s|paprika
chili flake,red pepper flake,pepper flake|s|flakes
cumin,cinnamon,nutmeg,allspice,clove,cardamom,garam masala,coriander|s|brownSpice
turmeric,curry powder,mustard,dijon mustard,saffron|s|goldSpice
honey,maple syrup,syrup,molasses|g|honey|wet
vanilla,vanilla extract|s|vinegar
chocolate,chocolate chip|s|chocolate|170
cocoa,cocoa powder|s|brownSpice|85
almond,walnut,pecan,cashew,pistachio,hazelnut,peanut,nut,pine nut,sesame seed,seed|g|nuts
peanut butter,tahini,almond butter|g|honey
coffee,espresso|g|darkCup
jam,jelly,ketchup,mayonnaise,salsa|g|tin
ice|o|water`.trim().split('\n').flatMap(row => {
  const [names, aisle, drawing, cup] = row.split('|');
  return names.split(',').map(name => ({ name, aisle: AISLES[aisle], drawing, wet: cup === 'wet', gramsPerCup: Number(cup) || (cup === 'wet' ? POURED[name] ?? (/oil$/.test(name) ? 218 : 240) : 0) }));
});
export const drawings = [...new Set(CATALOGUE.map(food => food.drawing))];

const IRREGULAR = { chillies: 'chili', chilies: 'chili', chilli: 'chili', chiles: 'chili', chile: 'chili', radishes: 'radish', berries: 'berry', boxes: 'box', inches: 'inch', leaves: 'leaf', loaves: 'loaf', halves: 'half', knives: 'knife', greens: 'greens', molasses: 'molasses', couscous: 'couscous', hummus: 'hummus', asparagus: 'asparagus', swiss: 'swiss', cookies: 'cookie', pies: 'pie' };
export function singular(word) {
  if (IRREGULAR[word]) return IRREGULAR[word];
  if (/[^aeiou]ies$/.test(word)) return word.replace(/ies$/, 'y');
  if (/(tomato|potato|ch|sh|ss|x)es$/.test(word)) return word.slice(0, -2);
  return /[^s]s$/.test(word) && word.length > 3 ? word.slice(0, -1) : word;
}
export function plural(word) {
  if (/(leaf|loaf|half)$/.test(word)) return word.replace(/f$/, 'ves');
  if (/(tomato|potato|ch|sh|ss|x)$/.test(word)) return `${word}es`;
  return /[^aeiou]y$/.test(word) ? word.replace(/y$/, 'ies') : `${word}s`;
}
export const words = text => (text.toLowerCase().match(/[\p{L}-]+/gu) ?? []).map(singular);

/** The main food in a name. English puts it last ("chicken broth" is broth), so the latest match wins, then the longest. */
export function lookup(name) {
  const text = ` ${words(name).join(' ')} `;
  let best = null;
  for (const food of CATALOGUE) {
    const start = text.lastIndexOf(` ${food.name} `);
    if (start < 0) continue;
    const end = start + food.name.length;
    if (!best || end > best.end || (end === best.end && food.name.length > best.food.name.length)) best = { food, end };
  }
  return best?.food ?? null;
}
