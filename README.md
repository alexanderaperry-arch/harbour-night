# Harbour Night

A clickable prototype that compares places to spend New Year's Eve on Sydney Harbour. It covers 49 vantage points and 4 sample boats.

**The facts are for NYE 2026 and were read on 28 December 2026.** Check the official page before you go anywhere. This is an independent project, not connected with the City of Sydney, the venues or the boat operators.

- Plain HTML with no build step. To run it: `python3 -m http.server 8765`, then open `http://localhost:8765`.
- Nothing you enter is sent to us. Choices stay in your browser. A shared link holds the spots, number of adults and children, and arrival time. It leaves out ages, budget and costs.
- Pictures are drawn illustrations. Boat pins are approximate, and distances are straight lines.
- The map uses [Leaflet](https://leafletjs.com) and [OpenStreetMap](https://www.openstreetmap.org/copyright). OpenStreetMap's shared map server is for light use only.

## The carry (added 28 December 2026)

- `carry.js`: for each spot, the walk from the useful stops, parking, when nearby roads start closing, and getting home. Closure and entry facts come from the official 2026 pages and maps.
- Walks were routed with Valhalla on OpenStreetMap data, through the official entry point where one is named. They are normal-day estimates and do not know about crowd barriers. Barangaroo (700 m) and the 1.8 km inside North Head are official figures.
- "Easy carry" limits (1.5 km with a bag, 1.2 km with a pram, 700 m with an esky) and walking speeds are our own rules of thumb.
- "Measure from where I'll park" sends the tapped point to routing.openstreetmap.de, a free service for light use. A paid product needs its own routing service.
- `photos.js` and `photos/`: 46 openly licensed Wikimedia Commons photos, credited in each spot's detail view. Spots with no suitable photo keep the drawing. Do not add photos from the official site or boat brokers without permission.
