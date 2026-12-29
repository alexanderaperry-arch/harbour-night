# Harbour Night

A clickable prototype that compares places to spend New Year's Eve on Sydney Harbour. It has two tabs: **By land** (49 vantage points) and **By sea** (34 private boat hires, 3 ticketed cruises and 20 places to watch from).

**The facts are for NYE 2026 and were read on 28 December 2026.** Check the official page before you go anywhere. This is an independent project, not connected with the City of Sydney, the venues, or any boat operator or broker.

- Plain HTML with no build step. To run it: `python3 -m http.server 8765`, then open `http://localhost:8765`.
- Nothing you enter is sent to us. Choices stay in your browser. A shared link holds the spots, number of adults and children, and arrival time. It leaves out ages, budget and costs.
- Pictures are drawn illustrations. Distances are straight lines.
- The map uses [Leaflet](https://leafletjs.com) and [OpenStreetMap](https://www.openstreetmap.org/copyright). OpenStreetMap's shared map server is for light use only.

## The carry (added 28 December 2026)

- `carry.js`: for each spot, the walk from the useful stops, parking, when nearby roads start closing, and getting home. Closure and entry facts come from the official 2026 pages and maps.
- Walks were routed with Valhalla on OpenStreetMap data, through the official entry point where one is named. They are normal-day estimates and do not know about crowd barriers. Barangaroo (700 m) and the 1.8 km inside North Head are official figures.
- "Easy carry" limits (1.5 km with a bag, 1.2 km with a pram, 700 m with an esky) and walking speeds are our own rules of thumb.
- "Measure from where I'll park" sends the tapped point to routing.openstreetmap.de, a free service for light use. A paid product needs its own routing service.
- `photos.js` and `photos/`: 46 openly licensed Wikimedia Commons photos, credited in each spot's detail view. Spots with no suitable photo keep the drawing. Do not add photos from the official site or boat brokers without permission.

## By sea (added 29 December 2026)

- `sea.html`, `sea.js`, `sea.css`, `sea-data.js`. `shared.js` and `style.css` serve both tabs. Group size is shared between tabs; other choices are kept apart.
- Boat facts come from operator and broker listings read on 29 December 2026. `null` means the listing does not say, and the app shows "Ask". `said: false` means the listing never mentions a skipper. Brokers disagree on some prices and passenger limits, and those are noted on the boat.
- Prices are for the whole boat. "If you fill it" is the lowest price a head at any size from your group up to the listed limit.
- Bays, zones, hours and wharf closures come from Transport for NSW for NYE 2026. The zones were traced from its map PDF and fitted to the OpenStreetMap shoreline, with a typical error of 6 m. They are for planning, never navigation.
- "Clear line" is a straight line at water level from one point in each bay, tested against the land on that map. It ignores buildings, trees, other boats and firework height.
- All of it needs re-reading when the 2027 map and prices are published.
