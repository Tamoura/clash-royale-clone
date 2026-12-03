/**
 * Test data shared by the Studio tests (studioSteps.test.ts, studioScreen.test.ts).
 */

/**
 * Champions as the Studio on 8fcfbcc saved them (JSON.stringify of
 * normalizeChampion, through saveChampion): slider values between the new
 * steps (1,750 health, 260 damage, a hit every 1.7 s), the old Tank
 * preset, an old Surprise with a float-sum hit speed, an Arabic name, a
 * flyer, and the untouched default.
 */
export const SAVED_ON_8FCFBCC: readonly string[] = [
  '{"name":"Rocky","count":2,"hp":1750,"damage":260,"hitSpeed":1.7,"range":4,"speed":"fast","abilities":{"flying":false,"targetsAir":false,"splash":true,"charge":false,"stun":false,"chill":false,"pierce":false,"jumpsRiver":false,"deathBomb":false,"buildingsOnly":false,"summoner":false},"look":{"body":3107800,"trim":15909198,"headgear":"crown","weapon":"axe","mood":"cute"}}',
  '{"name":"بطلي","count":1,"hp":3400,"damage":230,"hitSpeed":1.6,"range":0.8,"speed":"slow","abilities":{"flying":false,"targetsAir":false,"splash":false,"charge":false,"stun":false,"chill":false,"pierce":false,"jumpsRiver":false,"deathBomb":false,"buildingsOnly":true,"summoner":false},"look":{"body":9060290,"trim":5953480,"headgear":"horns","weapon":"hammer","mood":"angry"}}',
  '{"name":"Zed","count":4,"hp":450,"damage":110,"hitSpeed":1.2000000000000002,"range":6,"speed":"medium","abilities":{"flying":true,"targetsAir":true,"splash":false,"charge":false,"stun":false,"chill":false,"pierce":false,"jumpsRiver":false,"deathBomb":false,"buildingsOnly":false,"summoner":false},"look":{"body":9315498,"trim":1745824,"headgear":"none","weapon":"staff","mood":"wicked"}}',
  '{"name":"Champion","count":1,"hp":1200,"damage":180,"hitSpeed":1.3,"range":0.8,"speed":"medium","abilities":{"flying":false,"targetsAir":false,"splash":false,"charge":false,"stun":false,"chill":false,"pierce":false,"jumpsRiver":false,"deathBomb":false,"buildingsOnly":false,"summoner":false},"look":{"body":9060290,"trim":5953480,"headgear":"horns","weapon":"hammer","mood":"angry"}}',
];
