// Apre le indicazioni stradali con l'app mappe del dispositivo (Apple su
// iOS, app geo su Android), con fallback alle indicazioni OpenStreetMap.
export const openDirections = (park: {
  latitude: number;
  longitude: number;
  name: string;
}): void => {
  const { latitude, longitude, name } = park;
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  let url: string;
  if (/iphone|ipad|ipod/i.test(ua)) {
    url = `https://maps.apple.com/?daddr=${latitude},${longitude}`;
  } else if (/android/i.test(ua)) {
    url = `geo:${latitude},${longitude}?q=${latitude},${longitude}(${encodeURIComponent(name)})`;
  } else {
    url = `https://www.openstreetmap.org/directions?to=${latitude}%2C${longitude}`;
  }
  window.open(url, '_blank', 'noopener');
};
