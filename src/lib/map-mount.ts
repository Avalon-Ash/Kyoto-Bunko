/**
 * A drawn map stays up through a reload of the volume it already shows (the other language), so its open sheet
 * survives. Another volume's left-over spots are not drawn: the map would fit to them, and Leaflet drops the
 * fit to the full set if it arrives during that animation.
 */
export const mapStaysWhileLoading = (loadedVolume: string | null, volume: string, spots: number): boolean =>
  loadedVolume === volume && spots > 0;
