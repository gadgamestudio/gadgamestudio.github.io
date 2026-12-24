// Layouts, lessons and words. No game logic here. Interface texts are in text.js.

// Physical rows: [first key's x offset in key units, codes]
const ROWS = [
  [0, 'Backquote Digit1 Digit2 Digit3 Digit4 Digit5 Digit6 Digit7 Digit8 Digit9 Digit0 Minus Equal'.split(' ')],
  [1.5, 'KeyQ KeyW KeyE KeyR KeyT KeyY KeyU KeyI KeyO KeyP BracketLeft BracketRight Backslash'.split(' ')],
  [1.75, 'KeyA KeyS KeyD KeyF KeyG KeyH KeyJ KeyK KeyL Semicolon Quote'.split(' ')],
  [2.25, 'KeyZ KeyX KeyC KeyV KeyB KeyN KeyM Comma Period Slash'.split(' ')],
];

// Finger of every key: 0-3 left pinky..index, 4-7 right index..pinky, 8 thumbs
const FINGER = {};
[
  'Backquote Digit1 KeyQ KeyA KeyZ ShiftLeft',
  'Digit2 KeyW KeyS KeyX',
  'Digit3 KeyE KeyD KeyC',
  'Digit4 Digit5 KeyR KeyT KeyF KeyG KeyV KeyB',
  'Digit6 Digit7 KeyY KeyU KeyH KeyJ KeyN KeyM',
  'Digit8 KeyI KeyK Comma',
  'Digit9 KeyO KeyL Period',
  'Digit0 Minus Equal KeyP BracketLeft BracketRight Backslash Semicolon Quote Slash ShiftRight',
  'Space',
].forEach((s, f) => s.split(' ').forEach(c => { FINGER[c] = f; }));
const HOME = ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyJ', 'KeyK', 'KeyL', 'Semicolon'];

// Characters by row; ukPc differs only in where ґ and the apostrophe sit
const CHARS = {
  en: ['`1234567890-=', 'qwertyuiop[]\\', "asdfghjkl;'", 'zxcvbnm,./'],
  ukMac: ['ґ1234567890-=', "йцукенгшщзхї'", 'фівапролджє', 'ячсмитьбю.'],
  ukWin: ["'1234567890-=", 'йцукенгшщзхїґ', 'фівапролджє', 'ячсмитьбю.'],
};

// Each stage adds a few keys. Home row first, mirrored fingers, then the keys
// that open the most real words. '^' is the Shift stage.
const STAGES = {
  en: ['fj', 'dk', 'sl', 'a;', 'gh', 'ei', 'ru', 'ty', 'bn', 'wo', 'vm', 'c,', 'qp', 'x.', 'z/', '^'],
  uk: ['ао', 'вл', 'ід', 'фж', 'пр', 'ен', 'кг', 'ит', 'мь', 'уш', 'сб', 'цщ', 'йз', 'чю', 'яє', 'хї', "ґ'", '^'],
};

const WORDS = {
  en: `ask all add ad sad dad fad lad lass fall falls salad flask alas dads lads asks adds
gas has had hall half flag glad glass flash dash gash shall slash hash gala gasp lash hag saga
she he his is if like lake hide side field shield file filed idea ideal kid kids skill said sail life leaf hill fish dish deal head lead held kill jail hike hide desk seek see geese feel feed glide slide ladle leash eagle eagles shade
rule rush user real fire hire read dark hard lure ruler fresh great girl guard grade large jungle figure rare rider sugar fur drill dragon
they try yes yard year tide tail tall that this the tree treat street study duty dusty dirty greet light sight right fight fruit guest first last dust trust just jelly fly sky silky style style day stay tray hurry they rusty stairs
bin ban band hand land sand build built bright blue blade brush bush bend end and under hunter hunt thunder lantern blanket garden kitten rabbit bread brain train island friend behind night north tin sun run fun
wind window water wood wolf work word world white while how now know known snow slow low row grow throw flower tower two who own down town brown would should good food book look door floor room thought bottle button follow yellow show strong song long
move movie voice over river ever never love live brave give drive storm music moon time name game home some milk mouse mountain moment summer hammer mirror number remember arm warm small smell simple family
can car cat cloud clock cold cook cool crab craft crown castle child choice change chance circle coin color comet corner cover dance duck face fact force knock lock magic ocean pack peace piece place price rocket school science secret second since space track ticket voice
quick quiet queen quest quite question people paper party path pen person phone picture pilot pink pirate planet play please point power present prince print problem purple push help hope open happy sleep sharp ship shop stamp step stop temple
six box fox mix fix next text extra exit expert explain explore relax oxygen taxi exam example index complex
zero zoo zone maze lazy crazy dozen prize size freeze frozen puzzle breeze bronze horizon lizard wizard buzz jazz amazing`,
  uk: `вода два вдала овал лава влада давала довів вів вал вола
дід лід вада віл відділ дала довід діва
жало діжа ждав ждала жадав віджав
правда право порада парад опора пропажа вправа ріпа рада радів провів пара папір жар фара арфа провід відро дрова опір пора прірва двір лавра
один вона він воно не де план ніж лев поле перо дерево джерело пожежа перевал переправа веранда лаванда оренда народ неправда жерло рівне нора вже фен перед ера
книга дорога нога нагорода огорожа веселка ліпка казка коло око година кава каже кора пекар погода грог гора град легко далеко голова голка галка гвоздика король край кордон кава піна крок рік рок ранок
кит тато літо вітер вікно тигр квітка картина театр дитина годинник вогник дотик питання їжак пілот папороть вітрило крила тиждень картопля хвилина відповідь тепло поворот портрет політ стрілка
мова море мрія мить мир мама день дім думка пам'ять міст місто молоко камінь вогонь промінь кермо фільм форма мед олень кінь зимовий вільно приємно трамвай темрява метелик морква
шум туман шлях шукати груша душа тиша миша машина школа шапка рушник пошук вершина подушка музика рука друк кущ круг лук урок гуртом смуга мушля шепіт
сила сон сніг сонце слово село серце стіл стіна стежка сосна ліс клас страва весна осінь басейн собака небо риба бабуся борода бік берег барвінок будинок брама обрій соловей соняшник хліб олівець гриб добро дуб дбати бачити робота
цукор цирк церква цибуля цегла цікаво лице місяць вулиця пшениця криниця лисиця щастя щит щука дощ борщ площа щедро щоденник щогла що ще пуща хвощ ціль
йти йод мій твій край рай чай гай синій зелений гарний добрий війна спокій музей йогурт район зима зірка зуб заєць замок зерно золото звук земля знак казка поїзд роса береза мороз завтра запис загадка мозок
час часто чай чашка човен чоловік черепаха чудо дочка бочка ніч піч меч ключ обличчя вечір вечеря річка печиво точка учень юнак юшка ключик люди любов плющ бюро сюди нюх малюнок
яблуко ягода якір яма ялинка маяк пісня земля буря зоря няня має знає грає моє твоє єнот єдність моя твоя вишня кішечка поляна вітряк м'яч п'ять сім'я ім'я
хата хліб хмара холод хвиля хвіст хитрий хор горіх сміх успіх дах прихід ходити хутро їжа їжак їхати їсти її країна україна поїзд твої мої зграї солов'ї ході
ґава ґанок ґудзик ґрунт ґрати ґніт ґазда дзиґа аґрус ґречний ґедзь м'який п'ятниця комп'ютер здоров'я об'єкт під'їзд з'їзд в'язати пам'ятник п'єса подвір'я сузір'я`,
};

const PHRASES = {
  en: ['ask a lad', 'a glass flask', 'she likes a lake', 'fresh fruit is great', 'the light is right', 'slow and steady wins the race', 'better late than never',
    'look before you leap', 'practice makes perfect', 'actions speak louder than words', 'still waters run deep', 'time and tide wait for no man',
    'the quick brown fox jumps over the lazy dog', 'many hands make light work', 'every cloud has a silver lining', 'the river never sleeps'],
  uk: ['дід вів вола', 'права рада', 'він один', 'пан вів оленів', 'дорога до гори', 'дитина питала тата', 'море та вітер', 'без труда нема плода', 'тиха вода греблю рве',
    'крапля камінь точить', 'очі бояться а руки роблять', 'що посієш те й пожнеш', 'друзі пізнаються в біді', 'слово не горобець',
    'вчитися ніколи не пізно', 'вік живи вік учись', 'гуртом і чорта побореш', 'на городі бузина', 'маленька праця краща за велике безділля'],
};
const NAMES = {
  en: 'London Paris Oslo Berlin Kyiv Mary John Alice Peter Emma Rome Texas Japan Spain Friday Monday June April Nile Mars Venus Jupiter Dover York'.split(' '),
  uk: 'Київ Львів Одеса Харків Дніпро Полтава Луцьк Рівне Суми Чернігів Карпати Говерла Марія Іван Олена Тарас Леся Богдан Оксана Україна Європа Десна Ужгород Ямпіль Житомир Запоріжжя Галич Шацьк'.split(' '),
};
// generated syllables must never spell one of these
const BAD = /fuc|fuk|fag|dic|dik|nig|cum|cun|shit|tit|cock|slut|rape|хуй|хує|хуї|пизд|жид|їба|їбе|єба|єбе|бля|сук|сра|гій|муд/;

// Chapters of the campaign: first stage index of each one
const CHAPTERS = [0, 5, 11];
// The mage's trial: a short run for those who can already type. One act per chapter: [sparks, pairs, words, longest word]
const TRIAL = { acts: [[8, 6, 10, 5], [5, 7, 16, 7], [3, 5, 20, 9]], book: ['frost', 'storm', 'meteor'] };
const chapterOf = i => (i >= CHAPTERS[2] ? 2 : i >= CHAPTERS[1] ? 1 : 0);

// The spell book. after = levels that must be won first; len = letters in the incantation
const SPELLS = {
  frost:  { icon: 0, after: 1,  cost: 30, len: [4, 5], col: '#8fe6ff' },
  wind:   { icon: 1, after: 2,  cost: 25, len: [3, 4], col: '#c9f2dc' },
  storm:  { icon: 2, after: 4,  cost: 45, len: [5, 6], col: '#ffe766' },
  ward:   { icon: 3, after: 6,  cost: 40, len: [5, 6], col: '#ffc85a' },
  heal:   { icon: 4, after: 8,  cost: 50, len: [6, 7], col: '#7be08f' },
  meteor: { icon: 5, after: 10, cost: 75, len: [7, 10], col: '#ff7a3c' },
};
const UPGRADE = [0, 60, 150]; // crystals for spell level 2 and 3
