# PRTPL Vehicle Database · v1.0.0

Single-file web app for PRTPL (Prithvi Realcon & Transport Limited): vehicle records with driver and incharge, custom columns, Excel upload keyed on Vehicle No, modify and delete, reports and an activity log.

## Run
Open `index.html` in a modern browser. No build step. The Excel importer loads SheetJS (xlsx 0.18.5) from cdnjs, so an internet connection is needed for uploads.

## Structure
- Home: Dashboard and Database entry points
- Dashboard: fleet totals, incharge and driver load, column completeness, latest activity
- Database: Vehicle records, New entry, Excel upload, Activity log
- Data is stored in the browser's localStorage under `prtpl-vehicle-db-v1`

## Excel upload
- Recognised headers: Sr No, Vehicle No, Driver, Incharge (case and spacing ignored)
- Vehicle No is the unique key: existing vehicles are updated, new ones are added
- Other headers become custom columns, created if missing

## Version
1.0.0
