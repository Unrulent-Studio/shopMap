// The sections a supermarket is made of, and the words that belong to each.
//
// cold: how much we mind carrying it around (0 ambient, 0.3 chilled, 1 frozen).
// at:   where the section sits in a *typical* store, used until someone confirms
//       the real spot. [0..1 from entrance side to checkout side, zone], with
//       zone f/m/b = front/middle/back of an aisle and w = back wall.
// Words are German, English and Dutch.
const S = (id, label, icon, cold, at, words) => ({ id, label, icon, cold, at, words: words.split(',').map((w) => normalize(w)) });

export function normalize(text) {
  return text.toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

export const SECTIONS = [
  S('produce', 'Fruit & vegetables', '🥦', 0, [0, 'f'], 'obst,gemüse,fruit,vegetable,groente,apfel,äpfel,apple,appel,banane,banana,banaan,bananen,birne,pear,peer,orange,sinaasappel,mandarine,clementine,zitrone,lemon,citroen,limette,lime,limoen,traube,trauben,grape,druiven,erdbeere,strawberry,strawberries,aardbei,himbeere,raspberry,raspberries,heidelbeere,blaubeere,blueberry,blueberries,beeren,berries,kiwi,mango,ananas,pineapple,melone,melon,meloen,pfirsich,peach,nektarine,pflaume,plum,kirsche,cherry,cherries,avocado,tomate,tomato,tomaat,gurke,cucumber,komkommer,paprika,pepper,zucchini,courgette,aubergine,eggplant,karotte,möhre,carrot,wortel,kartoffel,potato,aardappel,süßkartoffel,sweet potato,zwiebel,onion,ui,uien,frühlingszwiebel,spring onion,knoblauch,garlic,knoflook,ingwer,ginger,gember,salat,lettuce,salad,sla,rucola,arugula,spinat,spinach,spinazie,brokkoli,broccoli,blumenkohl,cauliflower,bloemkool,kohl,cabbage,kohlrabi,lauch,porree,leek,prei,sellerie,celery,champignon,pilze,mushroom,kürbis,pumpkin,butternut,pompoen,spargel,asparagus,radieschen,radish,fenchel,rote bete,beetroot,petersilie,parsley,basilikum,basil,schnittlauch,chives,koriander,cilantro,minze,mint,dill,kräuter'),
  S('bread', 'Bread & bakery', '🥖', 0, [0, 'b'], 'brot,bread,brood,brötchen,bun,rolls,broodjes,baguette,ciabatta,toast,toastbrot,croissant,brezel,bagel,kuchen,cake,taart,knäckebrot,crispbread,wraps,tortilla,pita,fladenbrot,semmel,laugenstange,semmelbrösel,paniermehl,breadcrumbs'),
  S('deli', 'Cold cuts', '🥓', 0.3, [0.15, 'w'], 'wurst,aufschnitt,schinken,ham,salami,leberwurst,bacon,speck,würstchen,sausage,worst,mortadella,cold cuts,vleeswaren,rookworst,bratwurst,wiener'),
  S('meat', 'Meat & poultry', '🥩', 0.3, [0.3, 'w'], 'fleisch,meat,vlees,hackfleisch,hack,mince,minced meat,ground beef,gehakt,rind,beef,schwein,pork,hähnchen,hühnchen,huhn,chicken,kip,kipfilet,pute,turkey,steak,schnitzel,filet,gulasch,lamm,lamb,braten,hähnchenbrust'),
  S('fish', 'Fish', '🐟', 0.3, [0.45, 'w'], 'fisch,fish,vis,lachs,salmon,zalm,räucherlachs,forelle,trout,garnelen,shrimp,prawn,garnalen,hering,matjes,kabeljau,cod'),
  S('cheese', 'Cheese', '🧀', 0.3, [0.6, 'w'], 'käse,cheese,kaas,gouda,mozzarella,parmesan,feta,camembert,brie,emmentaler,cheddar,frischkäse,cream cheese,hüttenkäse,cottage cheese,halloumi,ricotta,mascarpone,schafskäse,burrata,reibekäse'),
  S('dairy', 'Milk & dairy', '🥛', 0.3, [0.8, 'w'], 'milch,milk,melk,butter,boter,margarine,joghurt,yoghurt,yogurt,quark,kwark,sahne,cream,slagroom,schmand,creme fraiche,saure sahne,sour cream,buttermilch,karnemelk,kefir,skyr,pudding,vla,milchreis,kakaogetränk'),
  S('plant', 'Plant-based chilled', '🌱', 0.3, [1, 'w'], 'tofu,tempeh,seitan,vegan,veggie,vegetarisch,hummus,falafel,vegetarische'),
  S('eggs', 'Eggs', '🥚', 0, [0.8, 'b'], 'ei,eier,egg,eieren'),
  S('breakfast', 'Cereal & spreads', '🥣', 0, [0.15, 'm'], 'müsli,muesli,cereal,cornflakes,haferflocken,oats,oatmeal,havermout,granola,marmelade,konfitüre,jam,honig,honey,honing,nutella,schokocreme,peanut butter,erdnussbutter,pindakaas,hagelslag,porridge'),
  S('coffee', 'Coffee & tea', '☕', 0, [0.15, 'b'], 'kaffee,coffee,koffie,espresso,kaffeebohnen,kaffeepads,kaffeekapseln,tee,tea,thee,kakao,cocoa,cacao,kaffeefilter,coffee filter'),
  S('baking', 'Baking', '🧁', 0, [0.3, 'm'], 'mehl,flour,bloem,meel,zucker,sugar,suiker,puderzucker,vanillezucker,vanille,backpulver,baking powder,bakpoeder,hefe,yeast,gist,natron,stärke,speisestärke,starch,mandeln,rosinen,raisins,kuvertüre,gelatine,backmischung,streusel,sirup,syrup'),
  S('pasta', 'Pasta, rice & grains', '🍝', 0, [0.3, 'b'], 'nudeln,nudel,pasta,spaghetti,penne,fusilli,lasagne,lasagneplatten,tagliatelle,makkaroni,reis,rice,rijst,couscous,bulgur,quinoa,linsen,lentils,linzen,gnocchi,noodle,kartoffelpüree,polenta'),
  S('canned', 'Tins & jars', '🥫', 0, [0.3, 'f'], 'dose,konserve,canned,tin,blik,passata,passierte tomaten,gehackte tomaten,tomatenmark,tomato paste,chopped tomatoes,mais,corn,kidneybohnen,kidney beans,bohnen,beans,bonen,kichererbsen,chickpeas,kikkererwten,erbsen,thunfisch,tuna,tonijn,suppe,soup,soep,brühe,broth,stock,bouillon,gewürzgurken,essiggurken,pickles,oliven,olives,olijven,sauerkraut,apfelmus,applesauce,kapern'),
  S('sauces', 'Oil, sauces & spices', '🫙', 0, [0.45, 'm'], 'öl,oil,olie,olivenöl,sonnenblumenöl,rapsöl,essig,vinegar,azijn,ketchup,senf,mustard,mosterd,mayonnaise,mayo,soße,sauce,sosse,saus,pesto,dressing,salz,salt,zout,pfeffer,black pepper,peper,gewürz,spice,kruiden,paprikapulver,curry,currypulver,zimt,cinnamon,oregano,kreuzkümmel,cumin'),
  S('world', 'World foods', '🌮', 0, [0.45, 'f'], 'sojasauce,soy sauce,sojasaus,kokosmilch,coconut milk,kokosmelk,currypaste,curry paste,reisnudeln,rice noodles,sushi,nori,taco,sambal,tahini,ramen,sriracha,reispapier'),
  S('snacks', 'Crisps & nuts', '🥨', 0, [0.6, 'm'], 'chips,crisps,flips,salzstangen,pretzels,nüsse,nuts,noten,erdnüsse,peanuts,cashew,cracker,popcorn,nachos,walnüsse,pistazien,studentenfutter'),
  S('sweets', 'Sweets & biscuits', '🍫', 0, [0.6, 'f'], 'schokolade,chocolate,chocolade,gummibärchen,haribo,süßigkeiten,sweets,candy,snoep,kekse,keks,cookies,biscuit,koekjes,riegel,bonbon,lakritz,drop,waffeln,stroopwafels,lebkuchen'),
  S('drinks', 'Soft drinks & water', '🧃', 0, [0.75, 'm'], 'wasser,water,mineralwasser,sprudel,saft,juice,sap,cola,limo,limonade,lemonade,fanta,sprite,eistee,ice tea,iced tea,schorle,energy drink,red bull,spezi,hafermilch,haferdrink,oat milk,havermelk,sojamilch,soy milk,mandelmilch,almond milk'),
  S('alcohol', 'Beer, wine & spirits', '🍷', 0, [0.9, 'm'], 'bier,beer,wein,wine,wijn,rotwein,weißwein,sekt,prosecco,champagner,aperol,gin,vodka,wodka,rum,whisky,whiskey,likör,radler,pils'),
  S('household', 'Household & paper', '🧻', 0, [0.75, 'f'], 'papier,toilettenpapier,klopapier,toilet paper,wc papier,küchenrolle,kitchen roll,paper towels,keukenrol,backpapier,baking paper,alufolie,foil,frischhaltefolie,müllbeutel,bin bags,trash bags,vuilniszakken,spülmittel,dish soap,afwasmiddel,spülmaschinentabs,dishwasher tablets,vaatwastabletten,waschmittel,detergent,wasmiddel,weichspüler,reiniger,cleaner,schwamm,sponge,servietten,napkins,batterien,batteries,kerzen,candles,glühbirne,gefrierbeutel,entkalker'),
  S('hygiene', 'Toiletries', '🧴', 0, [0.6, 'b'], 'shampoo,duschgel,shower gel,douchegel,seife,soap,zeep,zahnpasta,toothpaste,tandpasta,zahnbürste,toothbrush,deo,deodorant,creme,sonnencreme,sunscreen,rasierer,razor,taschentücher,tissues,zakdoekjes,tampons,binden,pads,wattestäbchen,pflaster,plasters,kondome'),
  S('baby', 'Baby', '🍼', 0, [0.9, 'b'], 'windeln,diapers,nappies,luiers,babybrei,baby food,feuchttücher,baby wipes,babymilch,baby'),
  S('pet', 'Pet food', '🐾', 0, [0.9, 'f'], 'katzenfutter,hundefutter,cat food,dog food,kattenvoer,hondenvoer,futter,katzenstreu,cat litter,kattenbak'),
  S('frozen', 'Frozen', '🧊', 1, [1, 'm'], 'eis,ice cream,ijs,vanilleeis,schokoeis,fruchteis,speiseeis,eiscreme,eiswürfel,ice cubes,pizza,tiefkühlpizza,fischstäbchen,fish fingers,fish sticks,pommes,fries,friet,rahmspinat,sorbet,kroketten'),
  S('checkout', 'At the checkout', '🧾', 0, [1, 'f'], 'kaugummi,chewing gum,gum,kauwgom,zigaretten,cigarettes,tabak,feuerzeug,lighter,pfand'),
];

export const sectionById = Object.fromEntries(SECTIONS.map((s) => [s.id, s]));

const FROZEN = /(^| )(tk|tiefkuhl\w*|tiefgekuhlt\w*|gefroren\w*|frozen|diepvries\w*)( |$)/;
const INFLECTION = new Set(['s', 'es', 'n', 'en', 'e', 'er']);

// 3 = the word itself (or its plural), 2 = the head of a compound
// ("Vollkornbrot" is bread), 1 = the start of a compound.
function matchKind(word, key) {
  if (word === key) return 3;
  if (key.length >= 3 && word.startsWith(key) && INFLECTION.has(word.slice(key.length))) return 3;
  if (key.length >= 4 && word.endsWith(key)) return 2;
  if (key.length >= 4 && word.startsWith(key)) return 1;
  return 0;
}

const isBetter = (a, b) => {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return false;
};

/** Guess the section for an item name; null when nothing fits. */
export function classify(name) {
  const text = normalize(name);
  if (FROZEN.test(text)) return 'frozen';
  const words = text.split(' ');
  let best = null;
  for (const section of SECTIONS) {
    for (const key of section.words) {
      let kind = 0, end = 0;
      const phrase = key.includes(' ');
      if (phrase) {
        const i = ` ${text} `.indexOf(` ${key}`);
        if (i >= 0) { kind = 3; end = text.slice(0, i + key.length).split(' ').length; }
      } else {
        words.forEach((w, i) => { const k = matchKind(w, key); if (k && k >= kind) { kind = k; end = i + 1; } });
      }
      if (!kind) continue;
      // Produce words are often just flavours ("strawberry yoghurt", "Joghurt
      // Erdbeere"), so they only win when nothing else matches properly.
      const strong = kind >= 2 && section.id !== 'produce' ? 1 : 0;
      const score = [phrase ? 1 : 0, strong, kind, end, key.length];
      if (!best || isBetter(score, best.score)) best = { score, id: section.id };
    }
  }
  return best && best.id;
}
