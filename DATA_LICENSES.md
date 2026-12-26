# Data and font licenses

The MIT License covers the code only. These files keep the license of their source.

| File | Source | License | Changes |
|---|---|---|---|
| `web/data/faults.js` | GEM Global Active Faults (Styron and Pagani 2020) | CC BY-SA 4.0 | Geometry simplified and re-encoded, selected attributes kept |
| `web/data/plates.js` | PB2002 (Bird 2003), GeoJSON by Hugo Ahlenius | ODC-By 1.0 | Simplified and re-encoded |
| `web/data/base.js` | Natural Earth | Public domain | Simplified and re-encoded |
| `web/fonts/*.woff` | Fira Sans, Mozilla / Carrois | SIL OFL 1.1, see `web/fonts/OFL.txt` | Subset to Latin |
| `tests/data/usgs_*` | USGS ComCat | Public domain | |
| `tests/data/noaa_kaf.txt` | NOAA NCEI/WDS Significant Earthquake Database, doi:10.7289/V5TD9V7K | Public domain | Subset |
| `tests/data/ghec_kaf.txt` | GEM Global Historical Earthquake Catalogue v1.0, © 2013 GEM Foundation | CC BY-SA 3.0 | Subset |
| `tests/data/gcmt_1976_2013.csv` | Global CMT, from the pyCSEP repository | BSD 3-Clause, © 2021 University of Southern California | |

The web version also hosts weekly copies of two catalogues under `mirror/`: NOAA/NCEI Significant Earthquake Database (public domain, selected fields) and GEM GHEC v1.0 (unmodified, CC BY-SA 3.0, © 2013 GEM Foundation, Albini et al. 2013).

Data the app downloads while running (USGS, EMSC, ISC, NOAA, GEM GHEC, AHEAD/EPICA, NGL) is not part of this repository and follows each provider's terms.
