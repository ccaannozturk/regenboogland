"""Builds descriptions.json: for words.find (level 'omschrijving') and words.spy (colour / category).

Every entry: word, spoken description, category, colours, tags and the claims the description makes.
A picture FITS a description when its tags hold every claim. Distractors are only taken from words that do NOT fit, so a
description always has exactly one right picture. Tags are generous (everything that is also true, from a child's point of
view), claims are narrow. tests/words.test.ts checks: the word exists with a picture, the description never contains the word,
the tags hold the claims, and 500+ generated questions never contain a fitting distractor.
Run:  python make-descriptions.py
"""
import json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
WORDS = os.path.normpath(os.path.join(HERE, '../../../../../content/words.json'))

# (word, category, colours, tags, description, claims)   claims: 'cat' = own category, 'col:x', 't:x'
E = []
def add(w, cat, cols, tags, text, claims):
    E.append((w, cat, cols, tags, text, claims))

# ---------------- eten ----------------
add('banaan', 'eten', ['geel'], ['boom'], 'Het is geel en een beetje krom. Je kunt het eten.', ['cat', 'col:geel'])
add('citroen', 'eten', ['geel'], ['boom', 'rond', 'zuur'], 'Het is geel en heel zuur. Je kunt er limonade van maken.', ['cat', 'col:geel', 't:zuur'])
add('appel', 'eten', ['rood', 'groen', 'geel'], ['boom', 'rond'], 'Het groeit aan een boom en het is rond. Je kunt het eten.', ['cat', 't:boom', 't:rond'])
add('peer', 'eten', ['groen', 'geel'], ['boom'], 'Het groeit aan een boom. Het is dik onderaan en dun bovenaan.', ['cat', 't:boom', 't:peervorm'])
add('kers', 'eten', ['rood'], ['boom', 'rond', 'klein'], 'Het is klein en rood en heeft een lang steeltje.', ['cat', 'col:rood'])
add('aardbei', 'eten', ['rood'], ['klein'], 'Het is rood en heeft kleine pitjes aan de buitenkant.', ['cat', 'col:rood'])
add('tomaat', 'eten', ['rood'], ['rond', 'groente'], 'Het is rond en rood. Het zit in de salade en op de pizza.', ['cat', 'col:rood'])
add('wortel', 'eten', ['oranje'], ['groente', 'ondergronds'], 'Het is oranje en lang. Konijnen vinden het lekker.', ['cat', 'col:oranje'])
add('sinaasappel', 'eten', ['oranje'], ['boom', 'rond'], 'Het is oranje en rond. Je kunt er sap van maken.', ['cat', 'col:oranje'])
add('druif', 'eten', ['paars', 'groen'], ['klein', 'tros'], 'Het is klein en rond en het hangt in een tros.', ['cat', 't:tros'])
add('komkommer', 'eten', ['groen'], ['groente'], 'Het is groen en lang. Het zit in de salade.', ['cat', 'col:groen'])
add('broccoli', 'eten', ['groen'], ['groente'], 'Het is groen en lijkt op een heel klein boompje.', ['cat', 'col:groen'])
add('kiwi', 'eten', ['bruin', 'groen'], ['fruit'], 'Van buiten is het bruin en harig. Van binnen is het groen.', ['cat', 'col:bruin'])
add('kaas', 'eten', ['geel'], ['melk'], 'Het is geel en heeft soms gaten. Muizen vinden het lekker.', ['cat', 'col:geel'])
add('brood', 'eten', ['bruin'], ['bakker'], 'De bakker maakt het. Je smeert er boter op.', ['cat', 't:bakker', 'col:bruin'])
add('taart', 'eten', ['roze', 'wit', 'bruin'], ['bakker', 'feest', 'zoet'], 'Het is zoet en groot. Je eet het op een feestje.', ['cat', 't:feest', 't:zoet'])
add('ijs', 'eten', ['wit', 'roze', 'bruin'], ['koud', 'zoet'], 'Het is koud en zoet. Je likt eraan in de zomer.', ['cat', 't:koud'])
add('pizza', 'eten', ['rood', 'geel'], ['rond', 'plat', 'warm'], 'Het is rond en plat. Er zit kaas en tomaat op.', ['cat', 't:plat', 't:rond'])
add('pannenkoek', 'eten', ['bruin', 'geel'], ['rond', 'plat', 'warm', 'bakker'], 'Het is rond en plat. Je eet het met stroop.', ['cat', 't:plat', 't:rond'])
add('friet', 'eten', ['geel'], ['lang'], 'Het is geel en lang. Je eet het met mayonaise.', ['cat', 'col:geel'])
add('popcorn', 'eten', ['wit', 'geel'], ['bioscoop'], 'Het knalt in de pan. Je eet het in de bioscoop.', ['cat', 't:bioscoop'])
add('soep', 'eten', ['bruin', 'rood', 'geel'], ['warm', 'lepel'], 'Het is warm en je eet het met een lepel.', ['cat', 't:lepel'])
add('hamburger', 'eten', ['bruin'], ['vlees', 'broodje'], 'Het zit in een rond broodje, met vlees en sla.', ['cat', 't:broodje'])
add('hotdog', 'eten', ['bruin', 'rood'], ['vlees', 'broodje', 'worst'], 'Het is een worstje in een lang broodje.', ['cat', 't:worst'])
add('koekje', 'eten', ['bruin'], ['bakker', 'zoet'], 'Het is rond en bruin. Je doopt het in je melk.', ['cat', 'col:bruin', 't:zoet'])
add('chocolade', 'eten', ['bruin'], ['zoet'], 'Het is bruin en zoet. Het smelt in je mond.', ['cat', 'col:bruin', 't:zoet'])
add('pinda', 'eten', ['bruin'], ['klein', 'noot'], 'Het is een kleine noot. Je kunt er een smeersel voor op brood van maken.', ['cat', 't:noot'])
add('boter', 'eten', ['geel'], ['melk', 'smeren'], 'Het is geel en zacht. Je smeert het op je brood.', ['cat', 'col:geel', 't:smeren'])
add('donut', 'eten', ['bruin', 'roze'], ['rond', 'zoet', 'gat', 'bakker'], 'Het is rond en zoet en heeft een gat in het midden.', ['cat', 't:gat'])
add('rijst', 'eten', ['wit'], ['korrel'], 'Het zijn kleine witte korrels. Je kookt het in water.', ['cat', 'col:wit', 't:korrel'])
add('aardappel', 'eten', ['bruin', 'geel'], ['groente', 'ondergronds'], 'Het groeit onder de grond. Je maakt er friet van.', ['cat', 't:ondergronds'])
add('ui', 'eten', ['bruin', 'geel', 'wit'], ['groente', 'ondergronds', 'huilen'], 'Als je het snijdt, moet je huilen.', ['cat', 't:huilen'])
add('watermeloen', 'eten', ['groen', 'rood'], ['fruit', 'groot', 'rond'], 'Van buiten is het groen en van binnen rood. Het is groot en sappig.', ['cat', 't:groot', 'col:groen'])

# ---------------- dieren ----------------
add('olifant', 'dier', ['grijs'], ['slurf', 'groot', 'rijden'], 'Het is een heel groot, grijs dier met een lange slurf.', ['cat', 't:slurf'])
add('giraf', 'dier', ['geel', 'bruin'], ['langhals', 'groot'], 'Het is een dier met een heel lange nek.', ['cat', 't:langhals'])
add('leeuw', 'dier', ['geel', 'bruin'], ['manen', 'groot', 'scherpetanden'], 'Het is een groot dier met een bos haar rond zijn kop. Het brult.', ['cat', 't:manen'])
add('tijger', 'dier', ['oranje', 'zwart'], ['strepen', 'groot', 'scherpetanden'], 'Het is een groot dier met oranje en zwarte strepen.', ['cat', 't:strepen', 'col:oranje'])
add('zebra', 'dier', ['zwart', 'wit'], ['strepen', 'paard'], 'Het lijkt op een paard, maar het heeft zwarte en witte strepen.', ['cat', 'col:zwart', 'col:wit', 't:strepen'])
add('koe', 'dier', ['zwart', 'wit', 'bruin'], ['boerderij', 'melk', 'groot'], 'Het is een dier op de boerderij. Het geeft melk en zegt boe.', ['cat', 't:melk', 't:boerderij'])
add('varken', 'dier', ['roze'], ['boerderij'], 'Het is een roze dier op de boerderij. Het rolt graag in de modder.', ['cat', 'col:roze', 't:boerderij'])
add('schaap', 'dier', ['wit'], ['boerderij', 'wol'], 'Het heeft wol en zegt mee. Je kunt er een trui van maken.', ['cat', 't:wol'])
add('kip', 'dier', ['wit', 'bruin', 'geel'], ['boerderij', 'vogel', 'ei', 'vliegt'], 'Het is een vogel op de boerderij. Het legt eieren en zegt tok.', ['cat', 't:boerderij', 't:ei', 't:vogel'])
add('paard', 'dier', ['bruin', 'wit', 'zwart'], ['boerderij', 'manen', 'rijden', 'groot'], 'Je kunt erop rijden. Het heeft vier benen en een lange staart.', ['cat', 't:rijden'])
add('hond', 'dier', ['bruin', 'zwart', 'wit'], ['huisdier', 'blaffen'], 'Het is een huisdier dat blaft. Je gaat ermee wandelen.', ['cat', 't:blaffen'])
add('kat', 'dier', ['grijs', 'zwart', 'wit', 'oranje'], ['huisdier', 'miauw', 'klein'], 'Het is een huisdier met snorharen. Het zegt miauw.', ['cat', 't:miauw'])
add('konijn', 'dier', ['wit', 'bruin', 'grijs'], ['huisdier', 'langeoren', 'springt', 'graaft', 'klein'], 'Het heeft lange oren en eet graag wortels. Het springt.', ['cat', 't:langeoren'])
add('muis', 'dier', ['grijs', 'bruin'], ['klein', 'kaas'], 'Het is heel klein en eet graag kaas. Het piept.', ['cat', 't:klein', 't:kaas'])
add('vis', 'dier', ['blauw', 'grijs', 'oranje', 'geel'], ['water', 'vinnen', 'geenpoten'], 'Het leeft in het water en heeft vinnen en schubben.', ['cat', 't:water', 't:vinnen'])
add('haai', 'dier', ['grijs'], ['water', 'vinnen', 'scherpetanden', 'groot'], 'Het is een grote vis met scherpe tanden. Het zwemt in de zee.', ['cat', 't:water', 't:scherpetanden'])
add('walvis', 'dier', ['blauw', 'grijs'], ['water', 'groot', 'vinnen'], 'Het is het grootste dier van de zee. Het spuit water uit zijn kop.', ['cat', 't:water', 't:groot'])
add('dolfijn', 'dier', ['grijs'], ['water', 'vinnen', 'springt'], 'Het zwemt in de zee en springt door de lucht. Het is heel slim.', ['cat', 't:water', 't:springt'])
add('krab', 'dier', ['rood', 'oranje'], ['water', 'scharen', 'klein'], 'Het loopt zijwaarts over het strand. Het heeft twee grote scharen.', ['cat', 't:scharen'])
add('kikker', 'dier', ['groen'], ['water', 'springt', 'klein'], 'Het is groen en springt. Het zegt kwaak.', ['cat', 'col:groen', 't:springt'])
add('slang', 'dier', ['groen', 'bruin'], ['geenpoten', 'ei', 'scherpetanden'], 'Het heeft geen poten en kruipt over de grond. Het sist.', ['cat', 't:geenpoten', 't:sissen'])
add('vlinder', 'dier', ['geel', 'oranje', 'blauw', 'wit', 'rood'], ['vliegt', 'insect', 'klein', 'ei'], 'Het vliegt van bloem naar bloem met mooie gekleurde vleugels.', ['cat', 't:vliegt', 't:insect'])
add('bij', 'dier', ['geel', 'zwart'], ['vliegt', 'insect', 'honing', 'strepen', 'klein'], 'Het is geel met zwarte strepen. Het maakt honing en kan steken.', ['cat', 't:honing'])
add('spin', 'dier', ['zwart', 'bruin'], ['insect', 'web', 'klein'], 'Het heeft acht poten en maakt een web.', ['cat', 't:web'])
add('slak', 'dier', ['bruin', 'geel'], ['insect', 'huisje', 'langzaam', 'geenpoten', 'klein'], 'Het draagt zijn huisje op zijn rug en is heel langzaam.', ['cat', 't:huisje', 't:langzaam'])
add('schildpad', 'dier', ['groen', 'bruin'], ['water', 'huisje', 'langzaam', 'ei'], 'Het heeft een harde schaal op zijn rug en loopt langzaam.', ['cat', 't:huisje', 't:langzaam'])
add('uil', 'dier', ['bruin', 'grijs'], ['vliegt', 'vogel', 'nacht', 'ei'], 'Het is een vogel die in de nacht wakker is. Het zegt oehoe.', ['cat', 't:vogel', 't:nacht'])
add('eend', 'dier', ['geel', 'wit', 'bruin'], ['vliegt', 'vogel', 'water', 'boerderij', 'ei'], 'Het is een vogel die kan zwemmen. Het zegt kwak.', ['cat', 't:vogel', 't:water'])
add('zwaan', 'dier', ['wit'], ['vliegt', 'vogel', 'water', 'langhals', 'ei', 'groot'], 'Het is een grote witte vogel met een lange nek. Het zwemt op het water.', ['cat', 't:vogel', 't:water', 'col:wit'])
add('papegaai', 'dier', ['groen', 'rood', 'blauw', 'geel'], ['vliegt', 'vogel', 'praten', 'ei'], 'Het is een vogel met mooie kleuren. Het kan woorden nazeggen.', ['cat', 't:vogel', 't:praten'])
add('pauw', 'dier', ['blauw', 'groen'], ['vogel', 'grotestaart', 'ei'], 'Het is een vogel met een enorme staart vol mooie ogen.', ['cat', 't:vogel', 't:grotestaart'])
add('flamingo', 'dier', ['roze'], ['vogel', 'water', 'langhals', 'vliegt', 'ei'], 'Het is een roze vogel die op één poot staat.', ['cat', 't:vogel', 'col:roze'])
add('haan', 'dier', ['rood', 'bruin', 'zwart'], ['boerderij', 'vogel', 'ei', 'kraaien'], 'Het is een vogel die in de ochtend kraait. Het heeft een rode kam.', ['cat', 't:kraaien'])
add('kangoeroe', 'dier', ['bruin'], ['springt', 'buidel', 'groot'], 'Het springt ver en heeft een buidel voor zijn baby.', ['cat', 't:buidel', 't:springt'])
add('panda', 'dier', ['zwart', 'wit'], ['bamboe', 'groot'], 'Het is zwart en wit en eet bamboe.', ['cat', 't:bamboe'])
add('beer', 'dier', ['bruin'], ['groot', 'honing', 'winterslaap', 'scherpetanden'], 'Het is een groot dier dat van honing houdt. In de winter slaapt het lang.', ['cat', 't:winterslaap', 't:groot'])
add('egel', 'dier', ['bruin'], ['stekels', 'klein', 'winterslaap'], 'Het heeft stekels op zijn rug en rolt zich op tot een bal.', ['cat', 't:stekels'])
add('vleermuis', 'dier', ['zwart', 'grijs'], ['vliegt', 'nacht', 'klein'], 'Het slaapt ondersteboven en vliegt in de nacht. Het is geen vogel.', ['cat', 't:nacht', 't:vliegt', 't:geenvogel'])
add('krokodil', 'dier', ['groen'], ['water', 'scherpetanden', 'groot', 'ei'], 'Het is een groot groen dier met heel veel scherpe tanden.', ['cat', 'col:groen', 't:scherpetanden'])
add('neushoorn', 'dier', ['grijs'], ['groot', 'hoorn'], 'Het is groot en grijs en heeft een hoorn op zijn neus.', ['cat', 't:hoorn', 't:groot'])
add('aap', 'dier', ['bruin'], ['klimmen', 'staart'], 'Het klimt in de bomen en houdt van bananen.', ['cat', 't:klimmen'])
add('eekhoorn', 'dier', ['bruin', 'rood'], ['klimmen', 'noten', 'staart', 'klein'], 'Het klimt in bomen en verzamelt noten voor de winter.', ['cat', 't:noten'])
add('wolf', 'dier', ['grijs'], ['huilt', 'scherpetanden', 'groot'], 'Het lijkt op een grote hond en huilt naar de maan.', ['cat', 't:huilt'])
add('geit', 'dier', ['wit', 'bruin'], ['boerderij', 'melk', 'hoorn', 'baard'], 'Het heeft hoorntjes en een baardje en klimt op rotsen.', ['cat', 't:baard'])
add('ezel', 'dier', ['grijs'], ['boerderij', 'langeoren', 'rijden'], 'Het is grijs met lange oren en zegt ie-aa.', ['cat', 'col:grijs', 't:langeoren'])
add('mol', 'dier', ['zwart', 'grijs'], ['ondergronds', 'graaft', 'klein'], 'Het woont onder de grond en graaft tunnels.', ['cat', 't:graaft'])
add('bever', 'dier', ['bruin'], ['water', 'dammen', 'klein'], 'Het bouwt dammen in de rivier met zijn tanden.', ['cat', 't:dammen'])
add('dinosaurus', 'dier', ['groen'], ['groot', 'scherpetanden', 'uitgestorven', 'ei'], 'Het was heel groot en leefde lang geleden. Nu leeft het niet meer.', ['cat', 't:uitgestorven'])

# ---------------- voertuigen ----------------
add('auto', 'voertuig', ['rood', 'blauw', 'wit', 'zwart', 'geel', 'groen'], ['wielen', 'weg'], 'Het heeft vier wielen en rijdt op de weg. Je zit erin.', ['cat', 't:wielen', 't:weg'])
add('fiets', 'voertuig', ['rood', 'blauw', 'zwart'], ['wielen', 'weg', 'trappen'], 'Het heeft twee wielen. Je trapt op de pedalen.', ['cat', 't:trappen'])
add('bus', 'voertuig', ['geel', 'rood', 'blauw', 'groen'], ['wielen', 'weg', 'halte', 'groot', 'betalen'], 'Het is groot en er zitten veel mensen in. Het stopt bij de halte.', ['cat', 't:halte'])
add('trein', 'voertuig', ['rood', 'blauw', 'geel', 'wit'], ['wielen', 'rails', 'groot', 'betalen'], 'Het rijdt op rails en stopt op het station.', ['cat', 't:rails'])
add('vliegtuig', 'voertuig', ['wit', 'blauw'], ['lucht', 'groot', 'betalen'], 'Het vliegt hoog in de lucht met grote vleugels.', ['cat', 't:lucht'])
add('helikopter', 'voertuig', ['rood', 'wit'], ['lucht'], 'Het vliegt in de lucht en heeft draaiende wieken boven op.', ['cat', 't:lucht', 't:wieken'])
add('boot', 'voertuig', ['rood', 'blauw', 'wit'], ['water', 'betalen'], 'Het drijft op het water. Je kunt ermee varen.', ['cat', 't:water'])
add('tractor', 'voertuig', ['groen', 'rood'], ['wielen', 'boer', 'groot'], 'Het is groot en de boer rijdt ermee over het land.', ['cat', 't:boer'])
add('brandweerauto', 'voertuig', ['rood'], ['wielen', 'weg', 'sirene', 'brandweer'], 'Het is rood en de brandweer rijdt ermee naar een brand.', ['cat', 't:brandweer'])
add('ambulance', 'voertuig', ['wit', 'rood'], ['wielen', 'weg', 'sirene', 'ziek'], 'Het rijdt met sirenes naar zieke mensen.', ['cat', 't:ziek'])
add('politieauto', 'voertuig', ['blauw', 'wit'], ['wielen', 'weg', 'sirene', 'politie'], 'Het is blauw en wit. De agent rijdt ermee.', ['cat', 't:politie'])
add('raket', 'voertuig', ['wit', 'rood'], ['lucht', 'ruimte'], 'Het vliegt naar de maan en de sterren.', ['cat', 't:ruimte'])
add('step', 'voertuig', ['rood', 'blauw'], ['wielen', 'duwen'], 'Je zet één voet erop en duwt jezelf vooruit.', ['cat', 't:duwen'])
add('vrachtwagen', 'voertuig', ['wit', 'rood', 'blauw'], ['wielen', 'weg', 'groot', 'spullen'], 'Het is heel groot en vervoert spullen naar de winkel.', ['cat', 't:spullen'])
add('taxi', 'voertuig', ['geel'], ['wielen', 'weg', 'betalen'], 'Je stapt erin en de chauffeur brengt je ergens naartoe. Daarna betaal je hem.', ['cat', 't:betalen'])
add('zeilboot', 'voertuig', ['wit', 'blauw'], ['water', 'zeil', 'wind'], 'Een groot doek vangt de wind en laat het varen.', ['cat', 't:zeil'])

# ---------------- kleding ----------------
add('broek', 'kleding', ['blauw', 'zwart', 'bruin'], ['benen', 'middel'], 'Je trekt het aan je benen. Er zitten twee pijpen aan.', ['cat', 't:benen'])
add('jurk', 'kleding', ['rood', 'blauw', 'roze', 'geel'], ['meisje', 'mouwen'], 'Een meisje trekt het aan. Het hangt in één stuk van haar schouders tot haar knieën.', ['cat', 't:meisje'])
add('rok', 'kleding', ['roze', 'blauw', 'rood'], ['meisje', 'middel'], 'Het hangt vanaf je middel naar beneden. Meisjes trekken het aan.', ['cat', 't:meisje', 't:middel'])
add('sok', 'kleding', ['wit', 'blauw', 'geel'], ['voet', 'benen'], 'Je trekt het aan je voet, onder je schoen.', ['cat', 't:voet', 't:zacht'])
add('schoen', 'kleding', ['zwart', 'bruin', 'wit'], ['voet', 'benen', 'veters'], 'Je trekt het over je sok. Er zitten vaak veters in.', ['cat', 't:voet', 't:veters'])
add('laars', 'kleding', ['zwart', 'geel', 'rood', 'bruin'], ['voet', 'benen', 'regen'], 'Je trekt het aan als het regent en er plassen zijn.', ['cat', 't:regen'])
add('muts', 'kleding', ['rood', 'blauw', 'wit', 'groen'], ['hoofd', 'winter', 'warm'], 'Je zet het op je hoofd als het koud is.', ['cat', 't:hoofd', 't:winter'])
add('pet', 'kleding', ['rood', 'blauw', 'zwart'], ['hoofd', 'klep'], 'Je zet het op je hoofd. Het heeft een klepje aan de voorkant.', ['cat', 't:hoofd', 't:klep'])
add('hoed', 'kleding', ['bruin', 'zwart', 'geel'], ['hoofd', 'rand'], 'Je zet het op je hoofd. Het heeft een brede rand.', ['cat', 't:hoofd', 't:rand'])
add('helm', 'kleding', ['geel', 'rood', 'blauw', 'wit'], ['hoofd', 'veilig'], 'Je zet het op je hoofd als je gaat fietsen, zodat je veilig bent.', ['cat', 't:veilig'])
add('handschoen', 'kleding', ['rood', 'blauw', 'zwart'], ['hand', 'winter', 'warm'], 'Je trekt het aan je hand. Er zitten vijf vingertjes in.', ['cat', 't:hand'])
add('sjaal', 'kleding', ['rood', 'blauw', 'geel'], ['nek', 'winter', 'warm'], 'Je doet het om je nek als het koud is.', ['cat', 't:nek', 't:winter'])
add('jas', 'kleding', ['rood', 'blauw', 'zwart', 'geel'], ['winter', 'warm', 'mouwen', 'regen'], 'Je trekt het aan over je kleren als het koud of nat is.', ['cat', 't:winter', 't:mouwen'])
add('bril', 'kleding', ['zwart', 'bruin'], ['ogen', 'glas', 'gezicht'], 'Je zet het op je neus om beter te kunnen zien.', ['cat', 't:ogen'])
add('shirt', 'kleding', ['rood', 'blauw', 'wit', 'geel'], ['mouwen'], 'Het heeft korte mouwen. Je trekt het aan over je hoofd.', ['cat', 't:mouwen'])
add('riem', 'kleding', ['bruin', 'zwart'], ['middel'], 'Je doet het om je middel, zodat je broek niet zakt.', ['cat', 't:middel', 't:gesp'])
add('stropdas', 'kleding', ['rood', 'blauw'], ['nek', 'pak'], 'Papa draagt het om zijn nek bij een pak.', ['cat', 't:nek', 't:pak'])
add('badpak', 'kleding', ['blauw', 'rood', 'roze'], ['zwemmen', 'water'], 'Je trekt het aan als je gaat zwemmen.', ['cat', 't:zwemmen'])

# ---------------- speelgoed ----------------
add('bal', 'speelgoed', ['rood', 'blauw', 'geel', 'wit'], ['rond', 'gooien', 'rollen'], 'Het is rond. Je kunt het gooien en schoppen.', ['cat', 't:rond', 't:gooien'])
add('pop', 'speelgoed', ['roze', 'bruin'], ['kleertjes', 'zacht'], 'Je kunt het kleertjes aandoen en het lijkt op een baby.', ['cat', 't:kleertjes'])
add('knuffel', 'speelgoed', ['bruin', 'roze', 'grijs'], ['zacht', 'knuffelen', 'bed'], 'Het is zacht en je neemt het mee naar bed. Je pakt het vast als je bang bent.', ['cat', 't:zacht', 't:knuffelen'])
add('puzzel', 'speelgoed', ['blauw', 'geel', 'rood'], ['stukjes'], 'Het bestaat uit stukjes die je in elkaar legt.', ['cat', 't:stukjes'])
add('blok', 'speelgoed', ['rood', 'blauw', 'geel', 'groen'], ['bouwen', 'stukjes'], 'Je stapelt er een toren van. Ze zijn van hout of plastic.', ['cat', 't:bouwen'])
add('vlieger', 'speelgoed', ['rood', 'blauw', 'geel'], ['wind', 'lucht', 'touw'], 'Het vliegt in de lucht aan een touwtje als het waait.', ['cat', 't:wind', 't:touw'])
add('schommel', 'speelgoed', ['geel', 'rood'], ['speeltuin', 'heenenweer'], 'Je zit erop en gaat heen en weer in de speeltuin.', ['cat', 't:heenenweer'])
add('glijbaan', 'speelgoed', ['rood', 'geel', 'blauw'], ['speeltuin', 'glijden'], 'Je klimt omhoog en glijdt dan naar beneden.', ['cat', 't:glijden'])
add('ballon', 'speelgoed', ['rood', 'blauw', 'geel', 'groen'], ['feest', 'lucht', 'knallen'], 'Het zit vol lucht en het knalt als je er een speld in prikt.', ['cat', 't:knallen'])
add('dobbelsteen', 'speelgoed', ['wit', 'rood'], ['gooien', 'stippen'], 'Het is een blokje met stippen. Je gooit ermee in een spel.', ['cat', 't:stippen'])
add('jojo', 'speelgoed', ['rood', 'blauw'], ['touw', 'opneer'], 'Het gaat aan een touwtje op en neer.', ['cat', 't:touw', 't:opneer'])

# ---------------- gereedschap ----------------
add('hamer', 'gereedschap', ['bruin', 'grijs'], ['spijker'], 'Je slaat er spijkers mee in hout.', ['cat', 't:spijker'])
add('zaag', 'gereedschap', ['grijs'], ['hout', 'tanden', 'zagen'], 'Het heeft scherpe tandjes en gaat heen en weer door een plank.', ['cat', 't:zagen'])
add('schep', 'gereedschap', ['rood', 'blauw'], ['zand', 'graven'], 'Je graaft er gaten mee in de tuin of in het zand.', ['cat', 't:graven'])
add('ladder', 'gereedschap', ['geel', 'grijs', 'bruin'], ['klimmen', 'hoog'], 'Je klimt erop om hoog te kunnen komen.', ['cat', 't:klimmen'])
add('zaklamp', 'gereedschap', ['geel', 'zwart', 'rood'], ['licht', 'batterij'], 'Het geeft licht in het donker en werkt op batterijen.', ['cat', 't:licht'])
add('magneet', 'gereedschap', ['rood', 'grijs'], ['ijzer'], 'Het trekt ijzer aan en blijft aan de koelkast kleven.', ['cat', 't:ijzer'])
add('kompas', 'gereedschap', ['bruin', 'grijs'], ['richting', 'naald'], 'Het wijst naar het noorden. Daarmee vind je de weg.', ['cat', 't:richting'])

# ---------------- in huis ----------------
add('bed', 'huis', ['blauw', 'wit', 'bruin'], ['slapen', 'kussen'], 'Je slaapt erin met een kussen en een warme deken.', ['cat', 't:slapen'])
add('stoel', 'huis', ['bruin', 'rood', 'blauw'], ['zitten', 'poten'], 'Je zit erop aan tafel. Het heeft vier poten.', ['cat', 't:zitten', 't:poten'])
add('lamp', 'huis', ['geel', 'wit'], ['licht', 'plafond'], 'Het hangt aan het plafond en geeft licht in de kamer.', ['cat', 't:licht', 't:plafond'])
add('kaars', 'huis', ['wit', 'rood', 'geel'], ['vlam', 'licht', 'feest'], 'Het brandt met een vlammetje. Op je verjaardag staat het op je taart.', ['cat', 't:vlam'])
add('klok', 'huis', ['wit', 'zwart', 'rood'], ['tijd', 'wijzers'], 'Het heeft twee wijzers en laat zien hoe laat het is.', ['cat', 't:wijzers'])
add('wekker', 'huis', ['rood', 'blauw', 'zwart'], ['tijd', 'wijzers', 'wakker'], 'Het gaat in de ochtend af met een hard geluid, zodat je wakker wordt.', ['cat', 't:wakker'])
add('deur', 'huis', ['bruin', 'wit', 'blauw'], ['open', 'inuit'], 'Je doet het open om naar binnen of naar buiten te lopen.', ['cat', 't:inuit'])
add('raam', 'huis', ['blauw', 'wit'], ['glas', 'open', 'uitkijken'], 'Je kijkt erdoor naar buiten. Het is van glas.', ['cat', 't:glas', 't:uitkijken'])
add('spiegel', 'huis', ['grijs', 'bruin'], ['glas', 'gezicht'], 'Je ziet jezelf erin als je ervoor staat.', ['cat', 't:gezicht'])
add('bezem', 'huis', ['bruin', 'geel'], ['vegen'], 'Je veegt er de vloer mee schoon.', ['cat', 't:vegen'])
add('emmer', 'huis', ['blauw', 'rood', 'geel'], ['water', 'hengsel'], 'Je doet er water in. Het heeft een hengsel.', ['cat', 't:hengsel'])
add('pan', 'huis', ['zwart', 'grijs'], ['koken', 'steel'], 'Je kookt er je eten in op het fornuis.', ['cat', 't:koken'])
add('lepel', 'huis', ['grijs'], ['bestek', 'eten'], 'Je eet er soep en yoghurt mee.', ['cat', 't:bestek', 't:soep'])
add('vork', 'huis', ['grijs'], ['bestek', 'eten', 'prikken', 'tanden'], 'Het heeft vier tanden en je prikt er in je eten.', ['cat', 't:prikken'])
add('mes', 'huis', ['grijs'], ['bestek', 'eten', 'snijden', 'scherp'], 'Het is scherp en je snijdt er je brood mee.', ['cat', 't:snijden'])
add('glas', 'huis', ['wit'], ['drinken', 'glas', 'water'], 'Je drinkt er water uit. Je kunt erdoorheen kijken.', ['cat', 't:drinken', 't:glas'])
add('fles', 'huis', ['wit', 'groen', 'blauw'], ['drinken', 'glas', 'dop'], 'Er zit een dop op en je schenkt er drinken uit.', ['cat', 't:dop'])
add('telefoon', 'huis', ['zwart', 'wit'], ['bellen', 'scherm'], 'Je belt ermee en praat met iemand ver weg.', ['cat', 't:bellen'])
add('televisie', 'huis', ['zwart'], ['scherm', 'film'], 'Je kijkt ernaar. Er zijn filmpjes en tekenfilms op.', ['cat', 't:scherm', 't:film'])
add('zeep', 'huis', ['roze', 'wit', 'blauw'], ['wassen', 'schuim'], 'Je wast je handen ermee. Er komt schuim van.', ['cat', 't:wassen', 't:schuim'])
add('kam', 'huis', ['blauw', 'zwart', 'rood'], ['haar', 'tanden'], 'Je haalt hem door je haar, dan zit het netjes.', ['cat', 't:haar'])
add('tandenborstel', 'huis', ['blauw', 'roze', 'groen'], ['tanden', 'poetsen'], 'Je poetst er elke dag je tanden mee.', ['cat', 't:poetsen'])
add('sleutel', 'huis', ['grijs', 'geel'], ['slot', 'deur'], 'Je steekt het in het slot om de deur open te doen.', ['cat', 't:slot'])

# ---------------- school ----------------
add('boek', 'school', ['rood', 'blauw', 'bruin'], ['lezen', 'bladzijden'], 'Je leest erin. Er staan verhalen en plaatjes in.', ['cat', 't:lezen', 't:bladzijden'])
add('potlood', 'school', ['geel', 'blauw', 'rood'], ['schrijven', 'puntig', 'gum'], 'Je schrijft en tekent ermee. Je kunt het uitgummen.', ['cat', 't:schrijven', 't:puntig'])
add('schaar', 'school', ['rood', 'blauw', 'grijs'], ['knippen', 'papier', 'scherp'], 'Je knipt er papier mee. Het heeft twee scherpe kanten.', ['cat', 't:knippen'])
add('liniaal', 'school', ['geel', 'blauw'], ['meten', 'recht'], 'Je trekt er rechte lijnen mee en je meet ermee.', ['cat', 't:meten'])
add('gum', 'school', ['roze', 'wit', 'blauw'], ['uitvegen'], 'Je veegt er potloodstrepen mee weg.', ['cat', 't:uitvegen'])
add('wereldbol', 'school', ['blauw', 'groen'], ['aarde', 'draaien'], 'Het is een ronde kaart van de hele aarde. Je kunt hem laten draaien.', ['cat', 't:aarde', 't:draaien'])
add('rugzak', 'school', ['blauw', 'rood', 'zwart'], ['rug', 'dragen'], 'Je draagt het op je rug en doet je boeken erin.', ['cat', 't:rug'])

# ---------------- instrumenten ----------------
add('piano', 'instrument', ['zwart', 'wit'], ['toetsen'], 'Het heeft witte en zwarte toetsen waar je op drukt.', ['cat', 't:toetsen'])
add('gitaar', 'instrument', ['bruin', 'rood'], ['snaren', 'tokkelen'], 'Het heeft snaren en je tokkelt erop met je vingers.', ['cat', 't:tokkelen'])
add('viool', 'instrument', ['bruin'], ['snaren', 'strijkstok', 'tokkelen'], 'Je legt het onder je kin en strijkt met een stok over de snaren.', ['cat', 't:strijkstok'])
add('trompet', 'instrument', ['geel'], ['blazen', 'toeter'], 'Het is van glimmend goud. Je blaast erin en drukt op drie knoppen.', ['cat', 't:blazen', 'col:geel'])
add('fluit', 'instrument', ['grijs', 'zwart', 'bruin'], ['blazen', 'gaatjes'], 'Het is lang en dun. Je blaast erin en bedekt de gaatjes met je vingers.', ['cat', 't:blazen', 't:gaatjes'])
add('trommel', 'instrument', ['rood', 'blauw'], ['slaan', 'stokjes'], 'Je slaat er met stokjes op. Het maakt een luid geluid.', ['cat', 't:slaan'])
add('xylofoon', 'instrument', ['rood', 'geel', 'blauw', 'groen'], ['slaan', 'stokjes', 'staafjes'], 'Het heeft gekleurde staafjes. Je slaat er met stokjes op.', ['cat', 't:staafjes'])
add('microfoon', 'instrument', ['zwart', 'grijs'], ['zingen', 'stem'], 'Je zingt of praat erin, zodat iedereen je kan horen.', ['cat', 't:stem', 't:zingen'])

# ---------------- planten ----------------
add('roos', 'plant', ['rood', 'roze', 'wit', 'geel'], ['bloem', 'doorns'], 'Het is een bloem met scherpe doorns aan de steel.', ['cat', 't:doorns', 't:bloem'])
add('tulp', 'plant', ['rood', 'geel', 'roze', 'paars'], ['bloem', 'bol'], 'Het is een bloem in de lente die uit een bolletje groeit.', ['cat', 't:bloem', 't:bol'])
add('zonnebloem', 'plant', ['geel', 'bruin'], ['bloem', 'groot'], 'Het is een heel grote gele bloem die naar de zon draait.', ['cat', 't:bloem', 't:groot', 'col:geel'])
add('cactus', 'plant', ['groen'], ['doorns', 'woestijn'], 'Het is groen met stekels en het groeit in de woestijn.', ['cat', 't:woestijn'])
add('boom', 'plant', ['groen', 'bruin'], ['stam', 'groot'], 'Het heeft een dikke stam en veel bladeren. Vogels maken er nesten in.', ['cat', 't:stam'])
add('klaver', 'plant', ['groen'], ['blaadjes'], 'Als je er één met vier blaadjes vindt, heb je geluk.', ['cat', 't:blaadjes'])
add('gras', 'plant', ['groen'], ['veld'], 'Het is groen en groeit op het veld. Koeien eten het.', ['cat', 'col:groen', 't:veld'])
add('paddenstoel', 'plant', ['rood', 'wit', 'bruin'], ['bos', 'hoedje'], 'Het groeit in het bos en heeft een hoedje op een steeltje.', ['cat', 't:hoedje'])

# ---------------- lichaam ----------------
add('neus', 'lichaam', ['roze'], ['ruiken', 'gezicht'], 'Hiermee kun je ruiken.', ['cat', 't:ruiken'])
add('oog', 'lichaam', ['wit', 'blauw', 'bruin'], ['zien', 'gezicht'], 'Hiermee kun je zien. Je hebt er twee van.', ['cat', 't:zien'])
add('oor', 'lichaam', ['roze'], ['horen', 'gezicht'], 'Hiermee kun je horen. Je hebt er twee van.', ['cat', 't:horen'])
add('tong', 'lichaam', ['roze', 'rood'], ['proeven', 'mond'], 'Hiermee proef je hoe lekker het is. Het zit in je mond.', ['cat', 't:proeven'])
add('tand', 'lichaam', ['wit'], ['bijten', 'mond'], 'Hiermee bijt je in een appel. Je poetst hem elke dag.', ['cat', 't:bijten'])
add('hand', 'lichaam', ['roze'], ['vingers', 'pakken'], 'Je hebt er vijf vingers aan en je kunt ermee zwaaien.', ['cat', 't:vingers'])
add('voet', 'lichaam', ['roze'], ['lopen', 'tenen'], 'Je zet hem in je schoen. Er zitten tenen aan.', ['cat', 't:tenen'])
add('hart', 'lichaam', ['rood'], ['kloppen', 'borst'], 'Het zit in je borst en gaat boem boem.', ['cat', 't:kloppen'])

# ---------------- hemel en weer ----------------
add('zon', 'hemel', ['geel', 'oranje'], ['dag', 'warm', 'licht'], 'Het is een grote gele bal aan de hemel. Overdag geeft het licht en warmte.', ['cat', 't:dag'])
add('maan', 'hemel', ['geel', 'wit', 'grijs'], ['nacht'], 'Je ziet hem in de nacht aan de hemel. Soms is hij rond en soms een sikkel.', ['cat', 't:nacht'])
add('ster', 'hemel', ['geel', 'wit'], ['nacht', 'twinkelen'], 'Het twinkelt in de nacht aan de hemel. Er zijn er heel veel.', ['cat', 't:twinkelen'])
add('regenboog', 'weer', ['rood', 'oranje', 'geel', 'groen', 'blauw', 'paars'], ['boog', 'kleuren'], 'Er zijn zeven kleuren in een grote boog. Je ziet hem als de zon schijnt en het regent.', ['cat', 't:boog'])
add('wolk', 'weer', ['wit', 'grijs'], ['pluizig', 'regen'], 'Het zweeft hoog aan de hemel. Het is wit of grijs en er kan regen uit vallen.', ['cat', 't:pluizig'])
add('sneeuwpop', 'weer', ['wit'], ['winter', 'koud', 'wortelneus'], 'Het is gemaakt van sneeuw, met een wortel als neus.', ['cat', 't:wortelneus'])
add('bliksem', 'weer', ['geel'], ['onweer', 'licht'], 'Het flitst aan de hemel bij onweer en daarna komt de donder.', ['cat', 't:onweer'])
add('paraplu', 'weer', ['rood', 'blauw', 'geel', 'zwart'], ['regen', 'open'], 'Je spant hem open als het regent, zodat je droog blijft.', ['cat', 't:regen', 't:open'])

# ---------------- gebouwen ----------------
add('kerk', 'gebouw', ['bruin', 'wit', 'rood'], ['toren', 'klokken'], 'Het is een gebouw met een hoge toren en klokken die luiden.', ['cat', 't:klokken'])
add('kasteel', 'gebouw', ['grijs', 'bruin'], ['toren', 'koning', 'wonen'], 'Er wonen een koning en een koningin. Het heeft torens en een gracht.', ['cat', 't:koning'])
add('school', 'gebouw', ['rood', 'geel'], ['leren'], 'Hier leer je lezen en rekenen met je juf en je klas.', ['cat', 't:leren'])
add('ziekenhuis', 'gebouw', ['wit', 'rood'], ['dokter', 'ziek'], 'Hier werken dokters die zieke mensen beter maken.', ['cat', 't:dokter'])
add('huis', 'gebouw', ['rood', 'bruin', 'wit'], ['wonen', 'dak'], 'Hier woon je met papa en mama. Het heeft een dak en een deur.', ['cat', 't:wonen', 't:dak'])
add('tent', 'gebouw', ['groen', 'oranje', 'blauw'], ['kamperen', 'doek'], 'Je slaapt erin als je gaat kamperen. Het is van doek.', ['cat', 't:kamperen'])

# ---------------- mensen ----------------
add('brandweerman', 'mensen', ['rood', 'geel'], ['brand', 'helm'], 'Hij blust branden met een grote slang vol water.', ['cat', 't:brand'])
add('dokter', 'mensen', ['wit'], ['ziek', 'helpen'], 'Zij maakt zieke mensen beter. Ze draagt een witte jas.', ['cat', 't:ziek', 't:helpen'])
add('kok', 'mensen', ['wit'], ['koken', 'muts'], 'Hij kookt lekker eten en draagt een hoge witte muts.', ['cat', 't:koken'])
add('astronaut', 'mensen', ['wit'], ['ruimte', 'helm'], 'Hij reist met een raket naar de ruimte en draagt een speciaal pak.', ['cat', 't:ruimte'])
add('boer', 'mensen', ['blauw', 'groen'], ['land', 'dieren'], 'Hij heeft koeien en varkens en werkt op het land.', ['cat', 't:land'])
add('clown', 'mensen', ['rood', 'wit', 'geel'], ['circus', 'neus'], 'Hij heeft een rode neus en maakt iedereen aan het lachen in het circus.', ['cat', 't:circus'])
add('prinses', 'mensen', ['roze'], ['kroon', 'jurk', 'kasteel'], 'Zij woont in een kasteel en draagt een kroon en een mooie jurk.', ['cat', 't:kroon', 't:meisje'])
add('koning', 'mensen', ['geel', 'rood'], ['kroon', 'kasteel', 'regeren'], 'Hij draagt een gouden kroon en regeert over het land.', ['cat', 't:kroon', 't:regeren'])
add('tovenaar', 'mensen', ['paars', 'blauw'], ['toveren', 'hoed'], 'Hij kan toveren met zijn toverstaf. Hij draagt een puntige hoed.', ['cat', 't:toveren'])


def main():
    words = {w['w']: w for w in json.load(open(WORDS, encoding='utf8'))}
    out, seen = [], set()
    for (w, cat, cols, tags, text, claims) in E:
        if w not in words:
            print('NOT A WORD', w); sys.exit(1)
        if w in seen:
            print('DOUBLE', w); sys.exit(1)
        seen.add(w)
        tg = ['cat:' + cat] + ['col:' + c for c in cols] + ['t:' + t for t in tags]
        cl = []
        for c in claims:
            cl.append('cat:' + cat if c == 'cat' else c)
        for c in cl:
            if c not in tg:
                tg.append(c)   # a claim is always a tag too
        out.append({'w': w, 'd': text, 'cat': cat, 'col': cols, 'tags': tg, 'claims': cl, 'art': words[w].get('art')})
    json.dump(out, open(os.path.join(HERE, 'descriptions.json'), 'w', encoding='utf8'), ensure_ascii=False, indent=0)
    print(len(out), 'descriptions')

main()
