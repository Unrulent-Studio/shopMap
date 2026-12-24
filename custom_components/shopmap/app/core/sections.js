// The sections a supermarket is made of, and the words that belong to each.
//
// cold: how much we mind carrying it around (0 ambient, 0.3 chilled, 1 frozen).
// at:   where the section sits in a *typical* store, used until someone confirms
//       the real spot. [0..1 from entrance side to checkout side, zone], with
//       zone f/m/b = front/middle/back of an aisle and w = back wall.
//       null: no usual place (magazines, clothing), so nothing is guessed.
// Words are German, English and Dutch.
const S = (id, label, icon, cold, at, words) => ({ id, label, icon, cold, at, words: words.split(',').map((w) => normalize(w)).filter(Boolean) });

export function normalize(text) {
  return text.toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

export const SECTIONS = [
  S('produce', 'Fruit & vegetables', '🥦', 0, [0, 'f'], 'obst,gemüse,fruit,vegetable,groente,apfel,äpfel,apple,appel,banane,banana,banaan,bananen,birne,pear,peer,orange,sinaasappel,mandarine,clementine,zitrone,lemon,citroen,limette,lime,limoen,traube,trauben,grape,druiven,erdbeere,strawberry,strawberries,aardbei,himbeere,raspberry,raspberries,heidelbeere,blaubeere,blueberry,blueberries,beeren,berries,kiwi,mango,ananas,pineapple,melone,melon,meloen,pfirsich,peach,nektarine,pflaume,plum,kirsche,cherry,cherries,avocado,tomate,tomato,tomaat,gurke,cucumber,komkommer,paprika,pepper,zucchini,courgette,aubergine,eggplant,karotte,möhre,carrot,wortel,kartoffel,potato,aardappel,süßkartoffel,sweet potato,zwiebel,onion,ui,uien,frühlingszwiebel,spring onion,knoblauch,garlic,knoflook,ingwer,ginger,gember,salat,lettuce,salad,sla,rucola,arugula,spinat,spinach,spinazie,brokkoli,broccoli,blumenkohl,cauliflower,bloemkool,kohl,cabbage,kohlrabi,lauch,porree,leek,prei,sellerie,celery,champignon,pilze,mushroom,kürbis,pumpkin,butternut,pompoen,spargel,asparagus,radieschen,radish,fenchel,rote bete,beetroot,petersilie,parsley,basilikum,basil,schnittlauch,chives,koriander,cilantro,minze,mint,dill,kräuter'),
  S('bread', 'Bread', '🥖', 0, [0, 'b'], 'brot,bread,brood,brötchen,bun,rolls,broodjes,baguette,ciabatta,toast,toastbrot,bagel,knäckebrot,crispbread,wraps,tortilla,pita,fladenbrot,semmel,semmelbrösel,paniermehl,breadcrumbs,vollkornbrot,roggenbrot,volkoren,sandwichtoast,zwieback,beschuit'),
  S('bakery', 'Fresh bakery', '🥐', 0, [0, 'b'], 'croissant,brezel,kuchen,cake,taart,laugenstange,berliner,donut,gebak,muffin,franzbrötchen,appelflap,plunder'),
  S('deli', 'Cold cuts', '🥓', 0.3, [0.15, 'w'], 'wurst,aufschnitt,schinken,ham,salami,leberwurst,bacon,speck,würstchen,sausage,worst,mortadella,cold cuts,vleeswaren,rookworst,bratwurst,wiener'),
  S('meat', 'Meat & poultry', '🥩', 0.3, [0.3, 'w'], 'fleisch,meat,vlees,hackfleisch,hack,mince,minced meat,ground beef,gehakt,rind,beef,schwein,pork,hähnchen,hühnchen,huhn,chicken,kip,kipfilet,pute,turkey,steak,schnitzel,filet,gulasch,lamm,lamb,braten,hähnchenbrust'),
  S('fish', 'Fish', '🐟', 0.3, [0.45, 'w'], 'fisch,fish,vis,lachs,salmon,zalm,räucherlachs,forelle,trout,garnelen,shrimp,prawn,garnalen,hering,matjes,kabeljau,cod'),
  S('cheese', 'Cheese', '🧀', 0.3, [0.6, 'w'], 'käse,cheese,kaas,gouda,mozzarella,parmesan,feta,camembert,brie,emmentaler,cheddar,frischkäse,cream cheese,hüttenkäse,cottage cheese,halloumi,ricotta,mascarpone,schafskäse,burrata,reibekäse'),
  S('dairy', 'Milk, butter & cream', '🥛', 0.3, [0.8, 'w'], 'milch,milk,melk,butter,boter,margarine,sahne,cream,slagroom,schmand,creme fraiche,saure sahne,sour cream,buttermilch,karnemelk,kefir,kakaogetränk,vollmilch,h milch,halfvolle melk,kondensmilch,koffiemelk'),
  S('yogurt', 'Yogurt & desserts', '🍮', 0.3, [0.8, 'w'], 'joghurt,yoghurt,yogurt,quark,kwark,skyr,pudding,vla,milchreis,dessert,toetje,grießbrei,fruchtzwerge,tiramisu'),
  S('plant', 'Plant-based chilled', '🌱', 0.3, [1, 'w'], 'tofu,tempeh,seitan,vegan,veggie,vegetarisch,hummus,falafel,vegetarische'),
  S('eggs', 'Eggs', '🥚', 0, [0.8, 'b'], 'ei,eier,egg,eieren'),
  S('breakfast', 'Cereal & spreads', '🥣', 0, [0.15, 'm'], 'müsli,muesli,cereal,cornflakes,haferflocken,oats,oatmeal,havermout,granola,marmelade,konfitüre,jam,honig,honey,honing,nutella,schokocreme,peanut butter,erdnussbutter,pindakaas,hagelslag,porridge'),
  S('coffee', 'Coffee & tea', '☕', 0, [0.15, 'b'], 'kaffee,coffee,koffie,espresso,kaffeebohnen,kaffeepads,kaffeekapseln,tee,tea,thee,kakao,cocoa,cacao,kaffeefilter,coffee filter'),
  S('baking', 'Baking', '🧁', 0, [0.3, 'm'], 'mehl,flour,bloem,meel,zucker,sugar,suiker,puderzucker,vanillezucker,vanille,backpulver,baking powder,bakpoeder,hefe,yeast,gist,natron,stärke,speisestärke,starch,mandeln,rosinen,raisins,kuvertüre,gelatine,backmischung,streusel,sirup,syrup'),
  S('pasta', 'Pasta, rice & grains', '🍝', 0, [0.3, 'b'], 'nudeln,nudel,pasta,spaghetti,penne,fusilli,lasagne,lasagneplatten,tagliatelle,makkaroni,reis,rice,rijst,couscous,bulgur,quinoa,linsen,lentils,linzen,gnocchi,noodle,kartoffelpüree,polenta'),
  S('canned', 'Tins & jars', '🥫', 0, [0.3, 'f'], 'dose,konserve,canned,tin,blik,passata,passierte tomaten,gehackte tomaten,tomatenmark,tomato paste,chopped tomatoes,mais,corn,kidneybohnen,kidney beans,bohnen,beans,bonen,kichererbsen,chickpeas,kikkererwten,erbsen,thunfisch,tuna,tonijn,suppe,soup,soep,brühe,broth,stock,bouillon,gewürzgurken,essiggurken,pickles,oliven,olives,olijven,sauerkraut,apfelmus,applesauce,kapern'),
  S('sauces', 'Sauces & condiments', '🫙', 0, [0.45, 'm'], 'ketchup,senf,mustard,mosterd,mayonnaise,mayo,soße,sauce,sosse,saus,pesto,dressing,grillsauce,bbq sauce,remoulade,sambal oelek'),
  S('oil', 'Oil & vinegar', '🫒', 0, [0.45, 'm'], 'öl,oil,olie,olivenöl,sonnenblumenöl,rapsöl,essig,vinegar,azijn,olijfolie,zonnebloemolie,balsamico,kokosöl,sesamöl'),
  S('spices', 'Spices & seasoning', '🧂', 0, [0.45, 'b'], 'salz,salt,zout,pfeffer,black pepper,peper,gewürz,spice,kruiden,paprikapulver,curry,currypulver,zimt,cinnamon,oregano,kreuzkümmel,cumin,specerijen,kaneel,muskat,nootmuskaat,chili,chiliflocken,lorbeer,kurkuma,brühwürfel'),
  S('world', 'World foods', '🌮', 0, [0.45, 'f'], 'sojasauce,soy sauce,sojasaus,kokosmilch,coconut milk,kokosmelk,currypaste,curry paste,reisnudeln,rice noodles,sushi,nori,taco,sambal,tahini,ramen,sriracha,reispapier'),
  S('snacks', 'Crisps & snacks', '🥨', 0, [0.6, 'm'], 'chips,crisps,flips,salzstangen,pretzels,cracker,popcorn,nachos,tortilla chips,reiswaffeln,rice cakes,rijstwafels,borrelnootjes'),
  S('nuts', 'Nuts & dried fruit', '🥜', 0, [0.6, 'm'], 'nüsse,nuts,noten,erdnüsse,peanuts,cashew,walnüsse,pistazien,studentenfutter,haselnüsse,datteln,dates,dadels,trockenfrüchte,cranberries,pinienkerne,sonnenblumenkerne'),
  S('sweets', 'Sweets & biscuits', '🍫', 0, [0.6, 'f'], 'schokolade,chocolate,chocolade,gummibärchen,haribo,süßigkeiten,sweets,candy,snoep,kekse,keks,cookies,biscuit,koekjes,riegel,bonbon,lakritz,drop,waffeln,stroopwafels,lebkuchen'),
  S('drinks', 'Water & soft drinks', '🥤', 0, [0.75, 'm'], 'wasser,water,mineralwasser,sprudel,cola,limo,limonade,lemonade,fanta,sprite,eistee,ice tea,iced tea,schorle,energy drink,red bull,spezi,tonic,ginger ale,sirup light,frisdrank,spa'),
  S('juice', 'Juice & plant drinks', '🧃', 0, [0.75, 'b'], 'saft,juice,sap,hafermilch,haferdrink,oat milk,havermelk,sojamilch,soy milk,mandelmilch,almond milk,smoothie,multivitaminsaft,sojadrink,reisdrink'),
  S('alcohol', 'Beer', '🍺', 0, [0.9, 'm'], 'bier,beer,radler,pils,alkoholfreies bier,weizen,weißbier,ipa,cider'),
  S('wine', 'Wine & spirits', '🍷', 0, [0.9, 'b'], 'wein,wine,wijn,rotwein,weißwein,sekt,prosecco,champagner,aperol,gin,vodka,wodka,rum,whisky,whiskey,likör,rosé,glühwein,jenever,tequila'),
  S('household', 'Cleaning & laundry', '🧽', 0, [0.75, 'f'], 'backpapier,baking paper,alufolie,foil,frischhaltefolie,müllbeutel,bin bags,trash bags,vuilniszakken,spülmittel,dish soap,afwasmiddel,spülmaschinentabs,dishwasher tablets,vaatwastabletten,waschmittel,detergent,wasmiddel,weichspüler,reiniger,cleaner,schwamm,sponge,gefrierbeutel,entkalker,allesreiniger,glasreiniger,wc reiniger,bleichmittel,schoonmaakmiddel,spültabs'),
  S('paper', 'Toilet & kitchen paper', '🧻', 0, [0.75, 'f'], 'papier,toilettenpapier,klopapier,toilet paper,wc papier,küchenrolle,kitchen roll,paper towels,keukenrol,servietten,napkins,toiletpapier,küchenpapier'),
  S('hygiene', 'Toiletries', '🧴', 0, [0.6, 'b'], 'shampoo,duschgel,shower gel,douchegel,seife,soap,zeep,zahnpasta,toothpaste,tandpasta,zahnbürste,toothbrush,deo,deodorant,creme,sonnencreme,sunscreen,rasierer,razor,taschentücher,tissues,zakdoekjes,tampons,binden,pads,wattestäbchen,zahnseide,mundspülung,haargel,haarspray,bodylotion,handcreme,rasierschaum'),
  S('health', 'Health & pharmacy', '💊', 0, [0.6, 'b'], 'pflaster,plasters,pleisters,kondome,vitamine,vitamins,vitamines,paracetamol,ibuprofen,hustensaft,hustenbonbons,nasenspray,schmerztabletten,magnesium'),
  S('cosmetics', 'Make-up & care', '💄', 0, [0.6, 'b'], 'make up,mascara,lippenstift,lipstick,nagellack,nail polish,foundation,gesichtscreme,abschminktücher,wattepads'),
  S('baby', 'Baby', '🍼', 0, [0.9, 'b'], 'windeln,diapers,nappies,luiers,babybrei,baby food,feuchttücher,baby wipes,babymilch,baby'),
  S('pet', 'Pet food', '🐾', 0, [0.9, 'f'], 'katzenfutter,hundefutter,cat food,dog food,kattenvoer,hondenvoer,futter,katzenstreu,cat litter,kattenbak'),
  S('frozen', 'Frozen', '🧊', 1, [1, 'm'], 'eiswürfel,ice cubes,pizza,tiefkühlpizza,fischstäbchen,fish fingers,fish sticks,pommes,fries,friet,rahmspinat,kroketten,tiefkühlgemüse,frozen vegetables,diepvriesgroente,fischfilet tk'),
  S('icecream', 'Ice cream', '🍦', 1, [1, 'm'], 'eis,ice cream,ijs,vanilleeis,schokoeis,fruchteis,speiseeis,eiscreme,sorbet,magnum,eis am stiel,ijsjes,waterijs'),
  S('checkout', 'At the checkout', '🧾', 0, [1, 'f'], 'kaugummi,chewing gum,gum,kauwgom,zigaretten,cigarettes,tabak,feuerzeug,lighter'),
  S('flowers', 'Flowers & plants', '💐', 0, [0, 'f'], 'blumen,flowers,bloemen,blumenstrauß,bouquet,boeket,tulpen,tulips,rosen,roses,rozen,pflanze,topfpflanze,kamerplant,blumenerde,potting soil'),
  S('magazines', 'Magazines & newspapers', '📰', 0, [1, 'f'], 'zeitung,newspaper,krant,zeitschrift,magazine,tijdschrift,magazin,illustrierte,rätselheft,fernsehzeitung'),
  S('ready', 'Ready meals & fresh pasta', '🥗', 0.3, null, 'fertiggericht,ready meal,maaltijd,kant en klaar,maaltijdsalade,frische pasta,verse pasta,pizzateig,blätterteig,bladerdeeg,sandwich,fertigsalat'),
  S('freefrom', 'Gluten-free & special diets', '🌾', 0, null, 'glutenfrei,gluten free,glutenvrij,laktosefrei,lactose free,lactosevrij,zuckerfrei'),
  S('kitchen', 'Kitchen & home goods', '🍳', 0, null, 'batterien,batteries,batterijen,kerzen,candles,kaarsen,glühbirne,light bulb,lamp,pfanne,topf,besteck,gläser,teller,trinkflasche,frischhaltedose,streichhölzer'),
  S('stationery', 'Stationery & cards', '✏️', 0, null, 'stift,kugelschreiber,pen,heft,notizbuch,notebook,grußkarte,greeting card,wenskaart,geschenkpapier,wrapping paper,cadeaupapier,klebeband,tesa,briefumschlag,envelope,envelop'),
  S('clothing', 'Clothing & textiles', '🧦', 0, null, 'socken,socks,sokken,strumpfhose,unterwäsche,handtuch,towel,handdoek,geschirrtuch,theedoek'),
  S('toys', 'Toys, gifts & seasonal', '🎁', 0, null, 'spielzeug,toy,toys,speelgoed,geschenk,gift,cadeau,adventskalender,weihnachtsdeko,deko,luftballons,balloons'),
  S('offers', 'Offers & promotions', '🏷️', 0, null, ''),
  S('bottles', 'Bottle return', '♻️', 0, [0, 'f'], 'pfand,leergut,statiegeld,pfandflaschen,bottle return,flessen inleveren'),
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
