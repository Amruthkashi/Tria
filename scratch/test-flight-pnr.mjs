// scratch/test-flight-pnr.mjs
import { lookupFlightByPNR } from '../../../../../Desktop/Tria/src/services/flightPnrService.ts';

async function run() {
  console.log('Testing live lookupFlightByPNR("LHR011")...');
  const flight = await lookupFlightByPNR('LHR011');
  console.log('LHR011 Found:', Boolean(flight), flight?.destinationCity);

  console.log('\nTesting live lookupFlightByPNR("LHR001")...');
  const flight2 = await lookupFlightByPNR('LHR001');
  console.log('LHR001 Found:', Boolean(flight2), flight2?.passengerName, flight2?.airline, flight2?.from, '->', flight2?.to);

  console.log('\nTesting non-existent PNR "XYZ999"...');
  const flight3 = await lookupFlightByPNR('XYZ999');
  console.log('XYZ999 Found:', Boolean(flight3));
}

run().catch(console.error);
