// Which business sells vehicles: the Showroom design offers a "Test ride" and names its list "The X range" there, and the editor's heading
// fields follow the same rule (lib/home-parts.ts headPartOf). A garage repairs them: most of its list is work, so it is not one.
const TRADE = /^(auto|bike|car|ev(?!ent)|showroom|garage|tyre|transport|motors?)/;
const WORK = /\b(service|servicing|repairs?|denting|painting|washing?|alignment|balancing|batter(y|ies)|gas top-?up|puncture|replacement|overhaul|detailing|foam wash|oil change)\b/i;

export const isWorkshop = (names: readonly string[]): boolean => names.length > 0 && names.filter((n) => WORK.test(n)).length * 2 > names.length;
export const sellsMotors = (categoryKey: string, names: readonly string[]): boolean => TRADE.test(categoryKey) && !isWorkshop(names);
