import { readingOrder } from './spot-order';

/**
 * One spelling per character that Kyoto names come in two of: old and new forms, the small ヶ, and the
 * Chinese and Japanese characters for coffee.
 * The first of each group stands for the rest. Full and half width are NFKC's job.
 * shortcut: only forms met in the place names; add a group when a search misses.
 */
const VARIANTS = ['台臺', 'ケヶ', 'カヵ', '稲稻', '円圓', '竜龍', '桜櫻', '沢澤', '滝瀧', '瀬瀨', '浜濱', '辺邊', '斎齋', '斉齊',
  '国國圀', '宝寶', '実實', '寿壽', '将將', '広廣', '庁廳', '弥彌', '径徑', '徳德', '恵惠', '戸戶户', '戻戾', '拝拜', '暦曆', '暁曉',
  '会會', '条條', '楼樓', '楽樂', '権權', '横橫', '歩步', '歴歷', '気氣', '浄淨', '温溫', '満滿', '焼燒', '禅禪', '総總', '県縣',
  '蔵藏', '芸藝', '薬藥', '虚虛', '号號', '虫蟲', '蚕蠶', '装裝', '覚覺', '観觀', '豊豐', '売賣', '郷鄉鄕', '釈釋', '鉄鐵', '関關',
  '随隨', '鶏雞鷄', '霊靈', '顕顯', '駅驛', '黄黃', '黒黑', '点點', '麦麥', '麺麵', '旧舊', '舗舖鋪', '荘莊庄', '庵菴', '万萬',
  '島嶋', '峰峯', '崎﨑嵜', '栄榮', '曽曾', '真眞', '内內', '区區', '参參', '仏佛', '伝傳', '厳嚴', '学學', '来來', '帰歸',
  '灯燈', '画畫', '発發', '静靜', '塩鹽', '高髙', '亀龜', '咖珈', '啡琲', '祇祗', '瑠琉'];
const CANONICAL = new Map(VARIANTS.flatMap(([first, ...rest]) => rest.map(other => [other, first] as const)));

/** Text as search compares it: width, case, character forms, kana type, spaces and middle dots no longer differ. */
export const fold = (text: string): string => Array.from(text.normalize('NFKC').toLowerCase(), char => CANONICAL.get(char) ?? char)
  .join('')
  .replace(/[ぁ-ゖ]/g, kana => String.fromCharCode(kana.charCodeAt(0) + 0x60))
  .replace(/[\s・]/g, '');

/** Everyday words that the names and tags spell another way. */
const SAME_WORDS = ([['咖啡廳', '喫茶'], ['喫茶店', '喫茶']] as const).map(pair => pair.map(fold));
const words = (query: string): string[] => query.normalize('NFKC').split(/\s+/)
  .map(word => SAME_WORDS.reduce((text, [typed, meant]) => text.replaceAll(typed, meant), fold(word)))
  .filter(Boolean);

/** Whether every word of the query is in one of the names. A blank query matches nothing. */
export function matches(names: readonly string[], query: string): boolean {
  const wanted = words(query);
  const folded = names.map(fold);
  return wanted.length > 0 && folded.some(name => wanted.every(word => name.includes(word)));
}

/**
 * A tag is also found by a word that holds its name (嵐山庭園 finds 庭園). Not by a one-character name:
 * 山 is in too many place names to mean the tag.
 */
export function tagMatches(labels: readonly string[], query: string): boolean {
  return matches(labels, query) || words(query).some(word => labels.map(fold).some(label => label.length > 1 && word.includes(label)));
}

/** The places whose Chinese or Japanese name matches: the exact name, then as a volume reads (lead tags), names that start so first. */
export function searchPlaces<T extends { id: string; name: string; jaName?: string; tagIds?: string[] }>(places: readonly T[], query: string): T[] {
  const wanted = words(query).join('');
  const names = (place: T) => [place.name, place.jaName ?? place.name];
  const found = places.filter(place => matches(names(place), query));
  const starts = (place: T) => Number(names(place).some(name => fold(name).startsWith(wanted)));
  return readingOrder(found.sort((a, b) => starts(b) - starts(a)),
    found.filter(place => names(place).some(name => fold(name) === wanted)).map(place => place.id));
}
