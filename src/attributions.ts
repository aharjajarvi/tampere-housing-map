import { attributions as english } from './config';
import { language, type Language } from './language';

type Credits = Readonly<Record<keyof typeof english, string>>;

/** The words of the credits. Names of sources and licences stay as they are. */
const finnish: readonly (readonly [string, string])[] = [
  ['Daycares and schools', 'Päiväkodit ja koulut'],
  ['daycares', 'päiväkodit'],
  ['schools', 'koulut'],
  ['Services', 'Palvelut'],
  ['Sports facilities', 'Liikuntapaikat'],
  ['University of Jyväskylä', 'Jyväskylän yliopisto'],
  ['Background map', 'Taustakartta'],
  ['Transit data', 'Joukkoliikennetiedot'],
  ['Trains', 'Junat'],
  ['Parks', 'Puistot'],
  ['Land cover', 'Maanpeite'],
  ['Green share', 'Vihreän osuus'],
  ['Homes, green areas, forests and lakes', 'Asutus, viheralueet, metsät ja järvet'],
  ['Housing prices and postal areas', 'Asuntojen hinnat ja postinumeroalueet'],
  ['Green cover', 'Viherpeite'],
  ['City of Tampere, land cover 2025', 'Tampereen kaupunki, maanpeite 2025'],
  ['City of Tampere', 'Tampereen kaupunki'],
  ['Statistics Finland', 'Tilastokeskus'],
  ['Source code and contact', 'Lähdekoodi ja yhteystiedot'],
  ['Routing: own', 'Reititys: oma'],
  ['Routing', 'Reititys'],
  [' server with timetables from', '-palvelin, aikataulut:'],
  ['Car and bike times', 'Auto- ja pyöräajat'],
  [' and ', ' ja '],
  ['streets', 'kadut'],
  [' contributors', '-kartoittajat'],
  ['recoloured', 'väritystä muutettu'],
  ['converted', 'muunnettu'],
  ['simplified', 'yksinkertaistettu'],
];

export function creditsIn(language: Language): Credits {
  if (language === 'en') return english;
  // Only the text between tags, never the addresses of links.
  const translate = (html: string) =>
    html.replace(/(^|>)[^<]+/g, (text) =>
      finnish.reduce((result, [from, to]) => result.replaceAll(from, to), text),
    );
  return Object.fromEntries(
    Object.entries(english).map(([id, html]) => [id, translate(html)]),
  ) as Credits;
}

/** Credits shown on the map, as HTML, in the language in use. */
export const attributions = creditsIn(language);
