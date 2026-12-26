[Türkçe](README.tr.md)

# GEI – Global Earthquake Intelligence

An Android app for exploring earthquakes, active faults and seismic statistics. It runs entirely on the phone: data comes straight from the public services, and the models are computed on the device. English by default, Turkish as second language.

- **3D globe** (plain WebGL2): earthquakes, 13,696 active fault segments, plate boundaries, density, measured GNSS motion
- **Catalogues:** USGS, EMSC, ISC; historical records from NOAA (since 2150 BC), GEM GHEC (1000–1903) and AHEAD/EPICA (1000–1899)
- **Fault timelines:** return periods, intervals, regularity, period scan, renewal models
- **Probabilities:** Poisson and temporal ETAS, tested on past data in time order
- **Assistant:** rule-based, answers are computed from the data with source, method and uncertainty. It is not a language model.

It does not predict earthquakes. It shows statistical probabilities and says how uncertain they are.

**Open it in your browser: https://mrbrkers.github.io/gei-android/** or [download the Android app](https://github.com/MrBrkers/gei-android/releases/latest).

## Build

- **GitHub Actions:** every push to `main` runs the tests, builds a signed APK and publishes it under Releases.
- **Without the Android SDK:** `python3 tools/build_apk.py`, then `python3 tools/verify_apk.py dist/GEI-Earthquake.apk`

The signing key is not in this repository. CI reads it from the `GEI_SIGNING_KEY` secret (a base64 PKCS#12 file with alias and password `gei`); without it, forks still get a debug APK as a build artifact. The Python script creates its own development key in `android/local.p12`.

- **Web version:** `python3 tools/build_site.py --mirror` puts the site in `dist/site`; `.github/workflows/pages.yml` publishes it to GitHub Pages on every push and refreshes the hosted catalogue copies weekly.

## Test

    node tests/models.test.js tests/data/gcmt_1976_2013.csv tests/data/usgs_2018-02_hafta.json
    node tests/history.test.js
    python3 tests/ui_test.py tests/data/usgs_2018-02_hafta.json tests/data/gcmt_1976_2013.csv /tmp

Architecture, data schema and roadmap (Turkish): `docs/MIMARI.md`

## Known limits

- In the browser, GNSS velocities (NGL) and ISC Bulletin lookups are not available because those servers do not allow web pages to read their data. The Android app has no such limit.
- InSAR is not connected; it needs an Earthdata account and a processing server.
- ETAS is temporal only and did not clearly beat Poisson in the regions tested so far.
- Old records are incomplete. Earthquakes are linked to faults by distance only.

## Data and credits

USGS ComCat (public domain) · EMSC (CC BY 4.0) · ISC Bulletin (citation required) · NOAA NCEI/WDS Significant Earthquake Database, doi:10.7289/V5TD9V7K (public domain) · GEM GHEC v1.0 (CC BY-SA 3.0; Albini et al. 2013) · AHEAD/EPICA v1.1 (CC BY 4.0; Rovida and Antonucci 2021) · GEM Global Active Faults (CC BY-SA 4.0; Styron and Pagani 2020) · PB2002 (Bird 2003; Ahlenius, ODC-By) · NGL MIDAS (Blewitt et al. 2016, 2018) · Natural Earth (public domain) · Fira Sans (SIL OFL 1.1) · Test data: Global CMT via pyCSEP (BSD-3)

## License

The code is under the [MIT License](LICENSE). Bundled data and fonts keep their own licenses, see [DATA_LICENSES.md](DATA_LICENSES.md).
