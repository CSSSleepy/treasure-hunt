/*
 * HUNT CONFIG — the only file you need to edit.
 *
 * ROUTES: each route is its own list of stops, unlocked by its `code`. Players type
 * their code on the start screen (case and spaces don't matter) and the phone keeps
 * that route, even after refresh. "Reset progress" goes back to the code box.
 * You can also send a link that skips the box: https://your-site/?code=DRAGON
 * Add ?route=<id> to the URL to force a route for testing.
 * Remove every `code` to go back to assigning routes at random.
 * Note: anyone who opens this file can see the codes (and the clues).
 *
 * How the clues chain together (per route):
 *   intro            -> leads players to stop 1
 *   stop 1 .clue     -> revealed on arriving at stop 1, leads to stop 2
 *   ...
 *   last stop .clue  -> revealed at the final stop (e.g. where the treasure is)
 *   finale           -> shown on the "You did it!" screen
 * A route can set its own `intro` / `finale`; otherwise the top-level ones are used.
 *
 * Get real coordinates by opening the app with ?setup at each hiding spot
 * (e.g. https://your-site.netlify.app/?setup) and tapping "Copy coordinates".
 */
window.HUNT_CONFIG = {
  // Change this string to wipe everyone's saved progress and route.
  huntId: "birthday-2026-v2",

  title: "Birthday Treasure Hunt",
  intro: "Your first clue: I have bark but never bite. Find the tallest one by the gate!",
  finale: "Every clue cracked! Head back to the party to claim your prize. 🎁",

  // Ignore GPS fixes less precise than this. Should be >= your largest radius.
  maxAccuracyMeters: 50,
  // Consecutive in-zone fixes needed to unlock (filters out one-off GPS jumps).
  requiredFixes: 2,
  // Show "about 120 m away". Set false to show only hot/cold words.
  showDistance: true,

  // "I'm here" fallback for GPS trouble. Set a PIN so only a grown-up can use it,
  // leave pin "" to just ask "are you sure?", or set enabled:false to hide it.
  // The PIN also protects "Reset progress", so kids can't switch to another team's code.
  manualArrival: { enabled: true, pin: "" },

  // PLACEHOLDER coordinates — replace every lat/lng with your real spots.
  routes: [
    {
      id: "red",
      code: "DRAGON", // what players type to get this route; must be unique
      name: "Red Dragons", // optional, shown under the title; omit to keep routes secret
      // intro: "Optional route-specific first clue", -32.098925956667124, 115.83808724627941
      waypoints: [
        {
          id: "red-1",
          name: "The Old Oak",
          lat: -32.21860734554548, lng: 115.68515502788917, radiusMeters: 25,
          clue: "Look under the loose stone at the oak's roots. Next, find where the ducks have lunch."
        },
        {
          id: "red-2",
          name: "Duck Pond",
          lat: -32.091267719170006, lng: 115.81732296558329, radiusMeters: 25,
          clue: "Quack! Your next stop has a seat for two and a view of the water."
        },
        {
          id: "red-3",
          name: "Lakeside Bench",
          lat: -32.06451680258166, lng: 115.76877495514518, radiusMeters: 20,
          clue: "Check under the bench! Then go where kids go up the ladder and down the slide."
        },
        {
          id: "red-4",
          name: "Playground",
          lat: -32.098925956667124, lng: 115.83808724627941, radiusMeters: 30,
          clue: "Slide on over to the place where you can grab a drink of water."
        }
      ]
    },
    {
      id: "blue",
      code: "SHARK",
      name: "Blue Sharks",
      intro: "Your first clue: Splash! Start where the ducks paddle.",
      waypoints: [
        {
          id: "blue-1",
          name: "Duck Pond",
          lat: 40.78210, lng: -73.96580, radiusMeters: 25,
          clue: "Now find where kids climb up the ladder and zoom down the slide."
        },
        {
          id: "blue-2",
          name: "Playground",
          lat: 40.78390, lng: -73.96620, radiusMeters: 30,
          clue: "Thirsty? Head to the water fountain."
        },
        {
          id: "blue-3",
          name: "Water Fountain",
          lat: 40.78310, lng: -73.96760, radiusMeters: 20,
          clue: "Last stop: where the music plays on Sundays."
        },
        {
          id: "blue-4",
          name: "Bandstand",
          lat: 40.78200, lng: -73.96800, radiusMeters: 30,
          clue: "🏴‍☠️ The treasure chest is hidden behind the bandstand steps. Dig in!"
        }
      ]
    }
  ]
};
