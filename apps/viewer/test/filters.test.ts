import { expect, it } from 'vitest';
import {
  filtersFrom,
  parseSearch,
  stringifySearch,
  toggle,
  validateSearch,
  withoutFilters,
} from '../src/report/filters';

it('writes addresses that people can read, and reads them back', () => {
  const search = { severity: 'critical,serious', text: 'कार्ट & more' };
  const address = stringifySearch(search);
  expect(address).toMatch(/^\?severity=critical,serious&text=/);
  expect(parseSearch(address)).toEqual(search);
  expect(stringifySearch({})).toBe('');
});

it('ignores names and values it does not know', () => {
  expect(validateSearch({ severity: 'critical', evil: 'x', zoom: 3 })).toEqual({
    severity: 'critical',
  });
  expect(filtersFrom({ severity: 'critical,awful', kind: 'nonsense' })).toMatchObject({
    severity: ['critical'],
    kind: [],
  });
});

it('turns values on and off and leaves nothing behind', () => {
  const once = toggle({ zoom: '4' }, 'language', 'hi');
  const twice = toggle(once, 'language', 'ta');
  expect(twice).toEqual({ zoom: '4', language: 'hi,ta' });
  expect(toggle(toggle(twice, 'language', 'hi'), 'language', 'ta')).toEqual({ zoom: '4' });
  expect(withoutFilters({ ...twice, text: 'x' })).toEqual({ zoom: '4' });
});
