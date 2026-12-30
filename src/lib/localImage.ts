/** Les médias intégrés au document sont autonomes et ne déclenchent aucun téléchargement. */
export function localImageSource(value?: string): string | undefined {
  return value && /^data:image\/[a-z0-9.+-]+[;,]/i.test(value) ? value : undefined;
}
