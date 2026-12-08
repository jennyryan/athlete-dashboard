export type TestCategory = "Body" | "Strength" | "Power" | "Speed";

export type SeedTest = {
  slug: string;
  name: string;
  unit: string;
  category: TestCategory;
  lowerIsBetter: boolean;
  /** Smallest and largest expected values, used for the 0–100 score. */
  rangeLow: number;
  rangeHigh: number;
  order: number;
};

export type SeedFile = {
  tests: SeedTest[];
  athletes: {
    key: string;
    name: string;
    classYear: string | null;
    heightIn?: number | null;
    sport: string;
    position: string;
    avatarSeed: string;
  }[];
  /** Each season's roster, with the athlete's class that season. Optional for older seed files. */
  rosters?: { season: number; athletes: { key: string; classYear: string | null }[] }[];
  /** Named testing sessions. Optional so older seed files still load. */
  sessions?: {
    name: string;
    startDate: string;
    endDate: string;
    completed: boolean;
    tests: string[];
    athletes: string[];
  }[];
  results: {
    athlete: string;
    test: string;
    date: string;
    value: number | null;
    status: "ok" | "dnt";
  }[];
};
