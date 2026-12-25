/** One dataset of the pipeline (spec section 6.5). */
export interface Dataset {
  readonly id: string;
  /** Downloads to data/raw/, skipping files that have not changed. */
  fetch(): Promise<void>;
  /** Turns the raw files into data/processed/ and says what it wrote. */
  build(): Promise<ManifestEntry>;
}

/** What data/processed/manifest.json records about a dataset. */
export interface ManifestEntry {
  /** Paths relative to data/processed/. */
  readonly files: readonly string[];
  readonly sourceUrl: string;
  readonly fetchedAt: string;
  /** HTML, as shown on the map. */
  readonly attribution: string;
}
