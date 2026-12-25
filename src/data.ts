/** Loads a file that `npm run data` built. Fails when it has not been run. */
export async function loadProcessed<T>(path: string): Promise<T> {
  const url = `${import.meta.env.BASE_URL}${path}`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`GET ${url} returned ${response.status}`);
  // For a missing file the dev server answers with the app's HTML page, which
  // fails here as invalid JSON.
  return (await response.json()) as T;
}
