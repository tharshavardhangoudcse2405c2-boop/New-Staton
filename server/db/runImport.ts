import { runStationAndTrainImport, writeImportedDatabaseToDisk } from './importer.ts';

const result = runStationAndTrainImport();
writeImportedDatabaseToDisk(result);

console.log('Import complete:');
console.log('Total Stations:', result.audit.totalImportedStations);
console.log('Active:', result.audit.activeOperationalStations, 'Halts:', result.audit.haltStations, 'Goods:', result.audit.goodsOnlyStations, 'Unverified:', result.audit.unverifiedRecords);
console.log('Duplicates Merged:', result.audit.duplicateRecordsRemoved, 'Missing Codes:', result.audit.missingStationCodes, 'Missing State:', result.audit.missingStateCount, 'Missing Zone:', result.audit.missingZoneCount);
console.log('States Covered:', result.audit.stateCoverage.length, 'Zones Covered:', result.audit.zoneCoverage.length);
console.log('Total Real Trains:', result.audit.totalRealTrainsImported, 'Total Stops:', result.audit.totalScheduleStopsImported);
console.log('Train Categories:', result.audit.trainCategoryCounts);
