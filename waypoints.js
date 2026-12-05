/*
 * HUNT CONFIG — the only file you need to edit.
 *
 * ROUTES: each route is its own list of stops, unlocked by its `code`. Players type
 * their code on the start screen (case and spaces don't matter) and the phone keeps
 * that route, even after refresh. "Reset progress" goes back to the code box.
 * You can also send a link that skips the box: https://your-site/?code=MANGO
 * Add ?route=<id> to the URL to force a route for testing.
 * Remove every `code` to go back to assigning routes at random.
 * Note: anyone who opens this file can see the codes (and the clues).
 *
 * How the clues chain together (per route):
 *   intro            -> leads players to stop 1
 *   stop 1 .clue     -> revealed on arriving at stop 1, leads to stop 2
 *   ...
 *   last stop .clue  -> revealed at the final stop
 *   finale           -> shown on the "You did it!" screen
 * A route can set its own `intro` / `finale`; otherwise the top-level ones are used.
 *
 * COORDINATES: taken from each venue's mapped location in OpenStreetMap (Nov 2026).
 * Bars mapped as a single point are usually at or near the door. Stops marked
 * "measured on site" were captured at the venue with ?setup. To make any stop exact, stand at its door with
 * ?setup open (e.g. https://your-site/?setup), wait for a small ±, and paste the copied
 * lat/lng over the one here.
 */
window.HUNT_CONFIG = {
  // Change this string to wipe everyone's saved progress and route.
  huntId: "birthday-2026-v3",

  title: "Birthday Treasure Hunt",
  intro: "Your first clue is waiting. Enter your team code to begin!",
  finale: "Every bar conquered! Happy birthday, Lanie! 🎂🥂",

  // Ignore GPS fixes less precise than this. Should be >= your largest radius.
  maxAccuracyMeters: 50,
  // Zones tighten to match the phone's GPS accuracy: with ±12 m the zone is 12 m,
  // never smaller than this and never bigger than the stop's radiusMeters.
  minRadiusMeters: 10,
  // Consecutive in-zone fixes needed to unlock (filters out one-off GPS jumps).
  requiredFixes: 2,
  // Offer a "Show how far away" tick box that adds "about 120 m away" to the hot/cold
  // words. It starts unticked and each phone remembers its choice.
  // Set false to hide the tick box and show only hot/cold words.
  showDistance: true,

  // "I'm here" fallback for GPS trouble. Set a PIN so only a grown-up can use it,
  // leave pin "" to just ask "are you sure?", or set enabled:false to hide it.
  // The PIN also protects "Reset progress", so players can't switch to another team's code.
  manualArrival: { enabled: true, pin: "" },

  // EMAIL ALERTS: paste the web app URL of notify/email-alerts.gs here to get an email
  // each time a team completes a stop, saying whether it was by location or forced
  // ("Mark as arrived"). No location is sent. Setup steps are at the top of that file.
  // Leave "" to turn alerts off. This file is public, so anyone could find the URL.
  notifyUrl: "https://script.google.com/macros/s/AKfycbwFc-SvnQgrjvwi0De04wUNEcTg6uZel5Hxjz2QMS6mW_XJ0mLaLPv5e7LdunFUTNvG/exec",

  // All stops are bars in central Fremantle. Every route finishes at Darling Darling.
  // Codes and team names are placeholders. Change them before handing out codes.
  routes: [
    {
      id: "route-1",
      code: "MANGO", // what players type to get this route; must be unique
      name: "Team Mango",
      intro: "First stop: find the company that's a little bit strange, tucked away on Nairn Street.",
      waypoints: [
        {
          id: "r1-strange-company",
          name: "Strange Company", // Nairn St
          lat: -32.0563248, lng: 115.7461288, radiusMeters: 25,
          clue: "Cheers! Next, spend the night with Ronnie on Market Street."
        },
        {
          id: "r1-ronnie-nights",
          name: "Ronnie Nights", // Market St
          lat: -32.0550361, lng: 115.7465271, radiusMeters: 25,
          clue: "Cheers! Now fly to the High Street bar named after a tropical bird (and a rum cocktail)."
        },
        {
          id: "r1-jungle-bird",
          name: "Jungle Bird", // High St
          lat: -32.0550829, lng: 115.7449062, radiusMeters: 25,
          clue: "Cheers! Final stop: Henry Street, darling, darling. The party's waiting."
        },
        {
          id: "r1-darling-darling",
          name: "Darling Darling", // 36 Henry St
          lat: -32.0558941, lng: 115.7445115, radiusMeters: 25,
          clue: "🎉 You made it to the final bar! Find the birthday crew inside."
        }
      ]
    },
    {
      id: "route-2",
      code: "WOMBAT",
      name: "Team Wombat",
      intro: "First stop: where the blacksmiths once worked. Find the old forge on High Street.",
      waypoints: [
        {
          id: "r2-old-forge",
          name: "Old Forge", // High St
          lat: -32.0535012, lng: 115.7491597, radiusMeters: 25,
          clue: "Cheers! Order in the court: your next stop is on Henderson Street."
        },
        {
          id: "r2-old-courthouse",
          name: "Old Courthouse", // Henderson St (measured on site)
          lat: -32.05469407926379, lng: 115.74989418630626, radiusMeters: 25,
          clue: "Cheers! Now drop anchor on South Terrace, at the home of Freo craft beer."
        },
        {
          id: "r2-sail-and-anchor",
          name: "Sail and Anchor", // 64 South Tce (measured on site)
          lat: -32.05617913711073, lng: 115.74869167168623, radiusMeters: 25,
          clue: "Cheers! Final stop: Henry Street, darling, darling. The party's waiting."
        },
        {
          id: "r2-darling-darling",
          name: "Darling Darling", // 36 Henry St
          lat: -32.0558941, lng: 115.7445115, radiusMeters: 25,
          clue: "🎉 You made it to the final bar! Find the birthday crew inside."
        }
      ]
    },
    {
      id: "route-3",
      code: "COMET",
      name: "Team Comet",
      intro: "First stop: seek the leafy bower on Parry Street.",
      waypoints: [
        {
          id: "r3-the-arbor",
          name: "The Arbor", // Parry St
          lat: -32.0566588, lng: 115.7500280, radiusMeters: 25,
          clue: "Cheers! Next, find the Irishman on South Terrace."
        },
        {
          id: "r3-mons-oshea",
          name: "Mons O'Shea", // 6 South Tce
          lat: -32.0553381, lng: 115.7471268, radiusMeters: 25,
          clue: "Cheers! Now spend the night with Ronnie on Market Street."
        },
        {
          id: "r3-ronnie-nights",
          name: "Ronnie Nights", // Market St
          lat: -32.0550361, lng: 115.7465271, radiusMeters: 25,
          clue: "Cheers! Final stop: Henry Street, darling, darling. The party's waiting."
        },
        {
          id: "r3-darling-darling",
          name: "Darling Darling", // 36 Henry St
          lat: -32.0558941, lng: 115.7445115, radiusMeters: 25,
          clue: "🎉 You made it to the final bar! Find the birthday crew inside."
        }
      ]
    },
    {
      id: "route-4",
      code: "PEPPER",
      name: "Team Pepper",
      intro: "First stop: get Fed on William Street.",
      waypoints: [
        {
          id: "r4-the-fed",
          name: "The Fed", // Federal Hotel, 23 William St (measured on site)
          lat: -32.0546470639193, lng: 115.74808716103202, radiusMeters: 25,
          clue: "Cheers! Next, go national on Market Street."
        },
        {
          id: "r4-the-national",
          name: "The National", // National Hotel, Market St (measured on site)
          lat: -32.054481876446374, lng: 115.74633567073857, radiusMeters: 25,
          clue: "Cheers! Now fly to the High Street bar named after a tropical bird (and a rum cocktail)."
        },
        {
          id: "r4-jungle-bird",
          name: "Jungle Bird", // High St
          lat: -32.0550829, lng: 115.7449062, radiusMeters: 25,
          clue: "Cheers! Final stop: Henry Street, darling, darling. The party's waiting."
        },
        {
          id: "r4-darling-darling",
          name: "Darling Darling", // 36 Henry St
          lat: -32.0558941, lng: 115.7445115, radiusMeters: 25,
          clue: "🎉 You made it to the final bar! Find the birthday crew inside."
        }
      ]
    },
    {
      id: "route-5",
      code: "ZEPHYR",
      name: "Team Zephyr",
      intro: "First stop: take flight on the corner of South Terrace. Darts at the ready!",
      waypoints: [
        {
          id: "r5-flight-club",
          name: "Flight Club", // 2 South Tce (measured on site)
          lat: -32.05529876139889, lng: 115.74691887259495, radiusMeters: 25,
          clue: "Cheers! Next, don't get locked up: find the ball and chain on Collie Street."
        },
        {
          id: "r5-old-ball-and-chain",
          name: "The Old Ball and Chain", // Collie St
          lat: -32.0572571, lng: 115.7457860, radiusMeters: 25,
          clue: "Cheers! Now find the company that's a little bit strange, tucked away on Nairn Street."
        },
        {
          id: "r5-strange-company",
          name: "Strange Company", // Nairn St
          lat: -32.0563248, lng: 115.7461288, radiusMeters: 25,
          clue: "Cheers! Final stop: Henry Street, darling, darling. The party's waiting."
        },
        {
          id: "r5-darling-darling",
          name: "Darling Darling", // 36 Henry St
          lat: -32.0558941, lng: 115.7445115, radiusMeters: 25,
          clue: "🎉 You made it to the final bar! Find the birthday crew inside."
        }
      ]
    }
  ]
};
