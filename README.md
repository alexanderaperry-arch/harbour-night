# Harbour Night

A clickable prototype that compares places to spend New Year's Eve on Sydney Harbour. It covers 49 vantage points and 4 sample boats.

**The facts are for NYE 2026 and were read on 28 December 2026.** Check the official page before you go anywhere. This is an independent project, not connected with the City of Sydney, the venues or the boat operators.

- Plain HTML with no build step. To run it: `python3 -m http.server 8765`, then open `http://localhost:8765`.
- Nothing you enter is sent to us. Choices stay in your browser. A shared link holds the spots, number of adults and children, and arrival time. It leaves out ages, budget and costs.
- Pictures are drawn illustrations. Boat pins are approximate, and distances are straight lines.
- The map uses [Leaflet](https://leafletjs.com) and [OpenStreetMap](https://www.openstreetmap.org/copyright). OpenStreetMap's shared map server is for light use only.
