const circuitIdsByOpenF1Key: Readonly<Record<number, string>> = {
  2: "silverstone", 4: "hungaroring", 6: "imola", 7: "spa", 9: "americas", 10: "albert_park",
  12: "sepang", 14: "interlagos", 15: "catalunya", 19: "red_bull_ring", 22: "monaco",
  23: "villeneuve", 39: "monza", 46: "suzuka", 49: "shanghai", 55: "zandvoort",
  59: "istanbul", 61: "marina_bay", 63: "bahrain", 65: "rodriguez", 70: "yas_marina",
  144: "baku", 147: "portimao", 149: "jeddah", 150: "losail", 151: "miami",
  152: "vegas", 153: "madring",
};
const cdn = "https://media.formula1.com/image/upload";
const supportedCircuits = new Set(Object.values(circuitIdsByOpenF1Key));

const circuitAliases: Readonly<Record<string, string>> = {
  albertpark: "albert_park", melbourne: "albert_park",
  algarveinternationalcircuit: "portimao", algarve: "portimao",
  istanbulpark: "istanbul", lusail: "losail", madring: "madring",
};

const venueHeaders: Readonly<Record<string, string>> = {
  albert_park: "Australia",
  americas: "USA",
  bahrain: "Bahrain",
  baku: "Azerbaijan",
  catalunya: "Spain",
  hungaroring: "Hungary",
  imola: "Emilia Romagna",
  interlagos: "Brazil",
  istanbul: "Turkey",
  jeddah: "Saudi_Arabia",
  losail: "Qatar",
  marina_bay: "Singapore",
  miami: "Miami",
  monaco: "Monaco",
  monza: "Italy",
  portimao: "Portugal",
  red_bull_ring: "Austria",
  rodriguez: "Mexico",
  shanghai: "China",
  silverstone: "Great Britain",
  spa: "Belgium",
  suzuka: "Japan",
  vegas: "Las Vegas",
  villeneuve: "Canada",
  yas_marina: "Abu Dhabi",
  zandvoort: "Netherlands",
};

function venuePhoto(id: string) {
  if (id === "madring") {
    return `${cdn}/t_16by9Centre/c_lfill,w_1400/q_auto/v1740000001/fom-website/2023/Spain/IFEMA_MADRID_PRENSA_005.webp`;
  }
  if (id === "sepang") return "/images/circuits/f1/sepang-cover.webp";
  const header = venueHeaders[id];
  return header ? `${cdn}/c_lfill,w_1400/q_auto/v1740000001/content/dam/fom-website/2018-redesign-assets/Racehub%20header%20images%2016x9/${encodeURIComponent(header)}.webp` : undefined;
}

export function resolveCircuitId(circuitId: string, circuitKey?: number | null) {
  return supportedCircuits.has(circuitId) ? circuitId
    : (circuitKey != null ? circuitIdsByOpenF1Key[circuitKey] : undefined) ?? circuitAliases[circuitId];
}

export function circuitMedia(circuitId: string, circuitKey?: number | null) {
  const id = resolveCircuitId(circuitId, circuitKey);
  return id ? {
    traceArtwork: `/images/circuits/f1/${id}.svg`,
    coverArtwork: venuePhoto(id),
  } : {};
}

const commonConstructors = {
  alpine: "alpine",
  aston_martin: "astonmartin",
  ferrari: "ferrari",
  haas: "haasf1team",
  mclaren: "mclaren",
  mercedes: "mercedes",
  rb: "racingbulls",
  red_bull: "redbullracing",
  williams: "williams",
};

const constructorSlugs: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  "2025": { ...commonConstructors, sauber: "kicksauber" },
  "2026": { ...commonConstructors, audi: "audi", cadillac: "cadillac" },
};

const sharedTeamColours = {
  alpine: "#00a1e8",
  aston_martin: "#229971",
  williams: "#1868db",
};

const teamColours: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  "2025": {
    ...sharedTeamColours,
    ferrari: "#ed1131", haas: "#9c9fa2", mclaren: "#f47600", mercedes: "#00d7b6",
    rb: "#6c98ff", red_bull: "#4781d7", sauber: "#01c00e",
  },
  "2026": {
    ...sharedTeamColours,
    audi: "#ff2d00", cadillac: "#aaaaad", ferrari: "#e8002d", haas: "#dee1e2",
    mclaren: "#ff8000", mercedes: "#27f4d2", rb: "#6692ff", red_bull: "#3671c6",
  },
};

const darkEmblems = new Set(["aston_martin", "mercedes", "audi", "cadillac"]);

function tint(colour: string) {
  return `e_colorize:100,co_rgb:${colour.slice(1)}`;
}

export function teamMedia(seasonId: string, constructorId: string) {
  const teams = constructorSlugs[seasonId];
  if (!teams || !Object.hasOwn(teams, constructorId)) return {};
  const team = teams[constructorId];
  const folder = `common/f1/${seasonId}/${team}/${seasonId}${team}`;
  const color = teamColours[seasonId]?.[constructorId];
  const emblemTint = color && darkEmblems.has(constructorId) ? `${tint(color)}/` : "";
  return {
    color,
    carArtwork: `${cdn}/c_scale,w_680/q_auto/v1740000001/${folder}carright.webp`,
    logoArtwork: `${cdn}/${emblemTint}c_scale,w_80/q_auto/v1740000001/${folder}logo.webp`,
  };
}

// Keep the published graphic tied to the race number it depicts.
const driverNumbers: Readonly<Record<string, Readonly<Record<string, readonly [number, string, string]>>>> = {
  "2025": {
    albon: [23, "williams", "alealb01"],
    antonelli: [12, "mercedes", "andant01"],
    alonso: [14, "astonmartin", "feralo01"],
    bearman: [87, "haasf1team", "olibea01"],
    bortoleto: [5, "kicksauber", "gabbor01"],
    colapinto: [43, "alpine", "fracol01"],
    doohan: [7, "alpine", "jacdoo01"],
    gasly: [10, "alpine", "piegas01"],
    hadjar: [6, "racingbulls", "isahad01"],
    hamilton: [44, "ferrari", "lewham01"],
    hulkenberg: [27, "kicksauber", "nichul01"],
    lawson: [30, "racingbulls", "lialaw01"],
    leclerc: [16, "ferrari", "chalec01"],
    max_verstappen: [1, "redbullracing", "maxver01"],
    norris: [4, "mclaren", "lannor01"],
    ocon: [31, "haasf1team", "estoco01"],
    piastri: [81, "mclaren", "oscpia01"],
    russell: [63, "mercedes", "georus01"],
    sainz: [55, "williams", "carsai01"],
    stroll: [18, "astonmartin", "lanstr01"],
    tsunoda: [22, "redbullracing", "yuktsu01"],
  },
  "2026": {
    albon: [23, "williams", "alealb01"],
    antonelli: [12, "mercedes", "andant01"],
    alonso: [14, "astonmartin", "feralo01"],
    arvid_lindblad: [41, "racingbulls", "arvlin01"],
    bearman: [87, "haasf1team", "olibea01"],
    bortoleto: [5, "audi", "gabbor01"],
    bottas: [77, "cadillac", "valbot01"],
    colapinto: [43, "alpine", "fracol01"],
    gasly: [10, "alpine", "piegas01"],
    hadjar: [6, "redbullracing", "isahad01"],
    hamilton: [44, "ferrari", "lewham01"],
    hulkenberg: [27, "audi", "nichul01"],
    lawson: [30, "racingbulls", "lialaw01"],
    leclerc: [16, "ferrari", "chalec01"],
    max_verstappen: [3, "redbullracing", "maxver01"],
    norris: [1, "mclaren", "lannor01"],
    ocon: [31, "haasf1team", "estoco01"],
    perez: [11, "cadillac", "serper01"],
    piastri: [81, "mclaren", "oscpia01"],
    russell: [63, "mercedes", "georus01"],
    sainz: [55, "williams", "carsai01"],
    stroll: [18, "astonmartin", "lanstr01"],
  },
};

export function driverPortraitMedia(seasonId: string, driverId: string) {
  const season = driverNumbers[seasonId];
  const graphic = season && Object.hasOwn(season, driverId) ? season[driverId] : undefined;
  if (!graphic) return undefined;
  const [, team, driver] = graphic;
  return `${cdn}/c_fill,g_north,w_480,h_540/q_auto:best/v1740000001/common/f1/${seasonId}/${team}/${driver}/${seasonId}${team}${driver}right.webp`;
}

export function driverNumberMedia(seasonId: string, driverId: string, number: number | null, colour?: string) {
  const season = driverNumbers[seasonId];
  const graphic = season && Object.hasOwn(season, driverId) ? season[driverId] : undefined;
  if (!graphic || graphic[0] !== number) return undefined;
  const [, team, driver] = graphic;
  const transform = colour && /^#[0-9a-f]{6}$/i.test(colour) ? `${tint(colour)}/f_webp,w_112/` : "";
  return `${cdn}/${transform}common/f1/${seasonId}/${team}/${driver}/${seasonId}${team}${driver}numberwhitefrless.svg`;
}
