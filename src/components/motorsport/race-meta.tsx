import type { Race } from "@/data/seasons";

export const statuses = {
  upcoming: "Upcoming", "in-progress": "Weekend underway", completed: "Completed",
  "results-unavailable": "Results unavailable", cancelled: "Cancelled",
};
const codes: Record<string, string> = {
  Australia: "AU", China: "CN", Japan: "JP", Bahrain: "BH", "Saudi Arabia": "SA", USA: "US",
  "United States": "US", Canada: "CA", Monaco: "MC", Spain: "ES", Austria: "AT", UK: "GB",
  "United Kingdom": "GB", Belgium: "BE", Hungary: "HU", Netherlands: "NL", Italy: "IT",
  Azerbaijan: "AZ", Singapore: "SG", Mexico: "MX", Brazil: "BR", Qatar: "QA",
  UAE: "AE", "United Arab Emirates": "AE", Malaysia: "MY", Portugal: "PT", Turkey: "TR", Türkiye: "TR",
};
export function RaceCountry({ race }: { race: Race }) {
  const country = race.country;
  const code = country && Object.hasOwn(codes, country) ? codes[country] : null;
  const flag = code && String.fromCodePoint(...Array.from(code, letter => letter.charCodeAt(0) + 127397));
  return country && <span>{flag && <span aria-hidden="true" className="mr-1.5">{flag}</span>}{country}</span>;
}

export function isSprintWeekend(race: Race) {
  return race.sessions?.some(session => session.kind === "sprint" && !session.cancelled);
}
