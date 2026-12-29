"""Prepare the optional B.C. hourly PM2.5 archive for the private viewer."""
from pathlib import Path
import argparse
import csv
import json
import math
import os
import re
from datetime import datetime
from hashlib import sha256

SOURCE = 'https://www.env.gov.bc.ca/epd/bcairquality/aqo/csv/Hourly_Raw_Air_Data/Air_Quality/PM25.csv'
CREDIT = ('Hourly PM2.5 readings. Contains information licensed under the Open Government '
          'Licence – British Columbia. The provincial raw observations are preliminary.\n'
          'https://www2.gov.bc.ca/gov/content/data/open-data/open-government-licence-bc\n' + SOURCE)


def rows(source):
    with source.open(newline='', encoding='utf-8-sig') as file:
        yield from csv.DictReader(file)


def archive(source, compare=()):
    series = {}
    dates = set()
    for row in rows(source):
        station, stamp = row['EMS_ID'].strip(), row['DATE_PST'].strip()
        value = row['REPORTED_VALUE'].strip()
        if (not re.fullmatch(r'[A-Za-z0-9_-]{1,20}', station)
                or row['UNITS'] != 'ug/m3' or row['PARAMETER'] != 'PM25'
                or value and (not re.fullmatch(r'-?\d+(?:\.\d+)?', value)
                              or not math.isfinite(float(value)))):
            raise ValueError('Unexpected station or units')
        if stamp not in dates:
            datetime.strptime(stamp, '%Y-%m-%d %H:%M')
            dates.add(stamp)
        by_hour = series.setdefault(station, {})
        if stamp in by_hour:
            raise ValueError(f'Repeated hour at {station}')
        by_hour[stamp] = value
    if not series or not dates:
        raise ValueError('No station records')
    for file in compare:
        station = file.stem
        individual = {r['DATE_PST']: r['PM25'] for r in rows(file) if r['EMS_ID'] == station}
        both = individual.keys() & series[station].keys()
        if not both or any(individual[t] != series[station][t] for t in both):
            raise ValueError('Station archive mismatch at ' + station)
        print('Matched', len(both), 'hours at', station)
    files = {
        k: 'DATE_PST,PM25\n' + ''.join(hour + ',' + data[hour] + '\n' for hour in sorted(data, reverse=True))
        for k, data in sorted(series.items()) if any(data.values())
    }
    return {'source': SOURCE, 'credit': CREDIT, 'sha256': sha256(source.read_bytes()).hexdigest(),
            'firstPST': min(dates), 'lastPST': max(dates), 'stations': len(series),
            'hours': sum(map(len, series.values())),
            'observations': sum(sum(bool(value) for value in data.values()) for data in series.values()),
            'files': files}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path, help='Downloaded PM25.csv from ' + SOURCE)
    parser.add_argument('--compare', type=Path, nargs='+', default=[], help='Optional per-station CSVs named by EMS ID')
    parser.add_argument('--out', type=Path, default=Path('dist/new/air/stations.json'))
    args = parser.parse_args()
    os.umask(0o077)
    data = archive(args.source, args.compare)
    args.out.parent.mkdir(exist_ok=True, parents=True)
    args.out.write_text(json.dumps(data, separators=(',', ':')) + '\n')
    print(data['observations'], 'observations from', len(data['files']), 'stations through', data['lastPST'], 'PST')
