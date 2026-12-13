// Modern Grand Prix configurations, verified against Formula 1's event circuit guides.
// https://www.formula1.com/en/racing/2026
const layouts: Readonly<Record<string, { since: number; km: number }>> = {
  albert_park: { since: 2022, km: 5.278 },
  americas: { since: 2012, km: 5.513 },
  bahrain: { since: 2012, km: 5.412 },
  baku: { since: 2016, km: 6.003 },
  catalunya: { since: 2023, km: 4.657 },
  hungaroring: { since: 2003, km: 4.381 },
  imola: { since: 2020, km: 4.909 },
  interlagos: { since: 2000, km: 4.309 },
  jeddah: { since: 2021, km: 6.174 },
  losail: { since: 2021, km: 5.419 },
  madring: { since: 2026, km: 5.414 },
  marina_bay: { since: 2023, km: 4.927 },
  miami: { since: 2022, km: 5.412 },
  monaco: { since: 2015, km: 3.337 },
  monza: { since: 2000, km: 5.793 },
  red_bull_ring: { since: 2014, km: 4.326 },
  rodriguez: { since: 2015, km: 4.304 },
  sepang: { since: 1999, km: 5.543 },
  shanghai: { since: 2004, km: 5.451 },
  silverstone: { since: 2011, km: 5.891 },
  spa: { since: 2007, km: 7.004 },
  suzuka: { since: 2003, km: 5.807 },
  vegas: { since: 2023, km: 6.201 },
  villeneuve: { since: 2002, km: 4.361 },
  yas_marina: { since: 2021, km: 5.281 },
  zandvoort: { since: 2021, km: 4.259 },
};

export function circuitLengthKm(id: string | undefined, year: number) {
  const layout = id && Object.hasOwn(layouts, id) ? layouts[id] : undefined;
  return layout && year >= layout.since ? layout.km : undefined;
}
