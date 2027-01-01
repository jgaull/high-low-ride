export const RIDE = {
  place: 'Duboce Park',
  lat: 37.7694,
  lon: -122.4334,
  timeZone: 'America/Los_Angeles',
  minLowF: 58, // no ride if tomorrow's low is below this
  maxWindMph: 8, // no ride if sustained wind is above this
  maxRainPct: 30, // no ride if the chance of rain is above this
  rideHours: [20, 21, 22], // rain and wind are checked for 8 to 11 p.m.
  decideHour: 8, // 8 a.m.: the call is made and locked
  trustHours: 24, // if the weather service is down, a forecast this recent still counts
  lastEmailHour: 19, // no ride emails from 7 p.m. on, it's too late to be useful
};

// Riders text this number to sign up. public/join-ride.svg has it too: see "Text alerts" in the README.
export const TEXT_NUMBER = '+14153846575';
