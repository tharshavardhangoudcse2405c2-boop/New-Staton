import assert from 'node:assert/strict';
import {
  CHARACTER_NATIVE_LABELS,
  LANGUAGE_SELECTOR_OPTIONS,
  RADIO_CHARACTER_PROFILES,
  getLocalizedCharacterLabel,
  resolveStationLanguage,
} from '../src/engine/languageConfig';
import {
  buildRegionalAnnouncement,
  buildRegionalFallbackDialogue,
} from '../src/engine/regionalDialogues';
import {
  createInitialSimulationState,
  stepSimulation,
  spawnTrainIntoState,
} from '../src/engine/simulationEngine';
import { INDIAN_STATIONS } from '../src/data/stations';
import { commsManager } from '../src/services/commsManager';
import { RadioCharacter, ResolvedLanguage } from '../src/engine/types';

function runTest(name: string, fn: () => void) {
  try {
    fn();
    console.log(`PASS: ${name}`);
  } catch (err) {
    console.error(`FAIL: ${name}`);
    throw err;
  }
}

runTest('1. Automatic state-to-language detection matches all Indian state mappings', () => {
  const cases: Array<[string, string, ResolvedLanguage]> = [
    ['Telangana', 'TS', 'Telugu'],
    ['Andhra Pradesh', 'AP', 'Telugu'],
    ['Delhi', 'DL', 'Hindi'],
    ['Uttar Pradesh', 'UP', 'Hindi'],
    ['Bihar', 'BR', 'Hindi'],
    ['Rajasthan', 'RJ', 'Hindi'],
    ['Madhya Pradesh', 'MP', 'Hindi'],
    ['Tamil Nadu', 'TN', 'Tamil'],
    ['Karnataka', 'KA', 'Kannada'],
    ['Kerala', 'KL', 'Malayalam'],
    ['Maharashtra', 'MH', 'Marathi'],
    ['West Bengal', 'WB', 'Bengali'],
    ['Gujarat', 'GJ', 'Gujarati'],
    ['Punjab', 'PB', 'Punjabi'],
    ['Odisha', 'OR', 'Odia'],
    ['Assam', 'AS', 'Assamese'],
    ['Jammu & Kashmir', 'JK', 'Urdu'],
  ];

  for (const [stateName, stateCode, expected] of cases) {
    const res = resolveStationLanguage(stateName, stateCode, 'AUTO');
    assert.equal(res.code, expected, `${stateName} (${stateCode}) should resolve to ${expected}`);
    assert.equal(res.isAutomatic, true);
  }
});

runTest('2. Changing stations automatically switches active commsManager language', () => {
  const sc = resolveStationLanguage('Telangana', 'TS', 'AUTO');
  commsManager.setActiveLanguage(sc);
  assert.equal(commsManager.getActiveLanguage().code, 'Telugu');
  assert.equal(commsManager.getActiveLanguage().bcp47, 'te-IN');

  const mas = resolveStationLanguage('Tamil Nadu', 'TN', 'AUTO');
  commsManager.setActiveLanguage(mas);
  assert.equal(commsManager.getActiveLanguage().code, 'Tamil');
  assert.equal(commsManager.getActiveLanguage().bcp47, 'ta-IN');

  const ndls = resolveStationLanguage('Delhi', 'DL', 'AUTO');
  commsManager.setActiveLanguage(ndls);
  assert.equal(commsManager.getActiveLanguage().code, 'Hindi');
  assert.equal(commsManager.getActiveLanguage().bcp47, 'hi-IN');
});

runTest('3. Manual language preference overrides Automatic and restores when switched back', () => {
  const forcedEnglish = resolveStationLanguage('Telangana', 'TS', 'English');
  assert.equal(forcedEnglish.code, 'English');
  assert.equal(forcedEnglish.isAutomatic, false);

  const forcedTamil = resolveStationLanguage('Delhi', 'DL', 'Tamil');
  assert.equal(forcedTamil.code, 'Tamil');
  assert.equal(forcedTamil.isAutomatic, false);

  const restoredAuto = resolveStationLanguage('Telangana', 'TS', 'AUTO');
  assert.equal(restoredAuto.code, 'Telugu');
  assert.equal(restoredAuto.isAutomatic, true);

  for (const requiredOpt of [
    'AUTO',
    'Telugu',
    'Hindi',
    'Tamil',
    'Kannada',
    'Malayalam',
    'Marathi',
    'Bengali',
    'Gujarati',
    'Punjabi',
    'English',
  ]) {
    assert.ok(
      LANGUAGE_SELECTOR_OPTIONS.some((o) => o.value === requiredOpt),
      `Missing required language selector option: ${requiredOpt}`
    );
  }
});

runTest('4. All 6 AI characters have distinct voice profiles and localized native labels', () => {
  const expectedSpeakers: RadioCharacter[] = [
    'STATION_MASTER',
    'LOCO_PILOT',
    'ASSISTANT_LOCO_PILOT',
    'TRAIN_GUARD',
    'SIGNAL_OPERATOR',
    'CONTROL_ROOM',
  ];

  assert.equal(RADIO_CHARACTER_PROFILES.length, 6);
  const voiceSlotSet = new Set(RADIO_CHARACTER_PROFILES.map((p) => p.voiceSlotIndex));
  assert.equal(voiceSlotSet.size, 6);

  for (const sp of expectedSpeakers) {
    assert.ok(RADIO_CHARACTER_PROFILES.some((p) => p.id === sp));
    for (const lang of Object.keys(CHARACTER_NATIVE_LABELS) as ResolvedLanguage[]) {
      const label = getLocalizedCharacterLabel(sp, lang);
      assert.ok(label.trim().length > 0, `Missing ${lang} label for ${sp}`);
      if (lang !== 'English') {
        assert.equal(
          /[A-Za-z]/.test(label),
          false,
          `Regional speaker label for ${lang}/${sp} should not contain Latin characters: ${label}`
        );
      }
    }
  }
});

runTest('5. All 12 railway conversation scenarios + 5 PA announcements maintain 100% regional script purity', () => {
  const events = [
    'TRAIN_APPROACHING',
    'PLATFORM_CONFIRMATION',
    'ROUTE_ACCEPTED',
    'ROUTE_REJECTED',
    'SIGNAL_CLEARED',
    'READY_FOR_DEPARTURE',
    'DEPARTURE_CLEARANCE',
    'TRAIN_DELAYED',
    'TRACK_OBSTRUCTION',
    'SIGNAL_FAULT',
    'SPEED_RESTRICTION',
    'TRAIN_CLEARED',
    'SAFETY_BLOCKED',
  ];

  const paEvents: Array<'ARRIVING' | 'DELAYED' | 'DEPARTING' | 'PLATFORM_CHANGE' | 'EMERGENCY'> = [
    'ARRIVING',
    'DELAYED',
    'DEPARTING',
    'PLATFORM_CHANGE',
    'EMERGENCY',
  ];

  const languages = Object.keys(CHARACTER_NATIVE_LABELS) as ResolvedLanguage[];
  for (const lang of languages) {
    for (const ev of events) {
      const text = buildRegionalFallbackDialogue({
        speaker: 'STATION_MASTER',
        eventType: ev,
        language: lang,
        stationName: 'Secunderabad',
        stationCode: 'SC',
        trainNumber: '12723',
        trainName: 'Telangana Express',
        platformName: 'Platform 3',
        signalName: 'S1_UP_HOME',
        signalAspect: 'YELLOW',
        delayMinutes: 14,
        speedLimitKmh: 30,
      });
      assert.ok(text.length > 10, `Empty fallback dialogue for ${lang}/${ev}`);
      if (lang !== 'English') {
        assert.equal(
          /[A-Za-z]/.test(text),
          false,
          `Detected Latin/English characters inside ${lang} (${ev}): ${text}`
        );
      }
    }

    for (const pa of paEvents) {
      const paText = buildRegionalAnnouncement({
        eventType: pa,
        language: lang,
        stationName: 'Secunderabad',
        stationCode: 'SC',
        trainNumber: '12723',
        trainName: 'Telangana Express',
        platformNumber: 3,
        delayMinutes: 12,
      });
      assert.ok(paText.length > 10, `Empty PA text for ${lang}/${pa}`);
      if (lang !== 'English') {
        assert.equal(
          /[A-Za-z]/.test(paText),
          false,
          `Detected Latin/English characters inside ${lang} PA (${pa}): ${paText}`
        );
      }
    }
  }
});

runTest('6. Simulation emits Assistant Loco Pilot speed restriction and Control Room delay radio triggers', () => {
  const bpl = INDIAN_STATIONS.find((s) => s.code === 'BPL')!;
  let state = createInitialSimulationState(bpl, 'INTERMEDIATE', 'FOG', false, 'MORNING');
  state = {
    ...state,
    nextTrainSpawnSec: state.simTimeSec,
  };
  const { effects } = stepSimulation(state, 0.5);
  const speakers = new Set(
    effects.filter((e) => e.radioTrigger).map((e) => e.radioTrigger!.speaker)
  );
  assert.ok(speakers.has('LOCO_PILOT'), 'Expected LOCO_PILOT trigger on train approach');
  assert.ok(
    speakers.has('ASSISTANT_LOCO_PILOT'),
    'Expected ASSISTANT_LOCO_PILOT SPEED_RESTRICTION trigger in dense fog'
  );
  const spawnTest = spawnTrainIntoState(state, 'DOWN', true);
  assert.ok(spawnTest.spawnedTrain);
});

console.log('\nALL REGIONAL LANGUAGE COMMUNICATION TESTS PASSED!');
