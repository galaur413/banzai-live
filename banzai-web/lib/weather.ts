import axios from 'axios';

const BANZAI_LAT = 21.660119;
const BANZAI_LON = -158.054841;

export async function getOfficialWeather() {
  try {
    const response = await axios.get('https://api.open-meteo.com/v1/forecast', {
      params: {
        latitude: BANZAI_LAT,
        longitude: BANZAI_LON,
        current: 'precipitation,rain,showers,weather_code',
        timezone: 'auto',
        precipitation_unit: 'inch',
      },
    });

    const current = response.data.current;
    
    // Simple logic: If precipitation > 0 or rain > 0, it's officially wet.
    const isRaining = current.precipitation > 0 || current.rain > 0 || current.showers > 0;
    
    return {
      isRaining,
      precipitation: current.precipitation,
      weatherCode: current.weather_code, // WMO Weather interpretation codes (e.g., 61, 63, 65 are rain)
    };
  } catch (error) {
    console.error('Failed to fetch official weather:', error);
    return null;
  }
}
