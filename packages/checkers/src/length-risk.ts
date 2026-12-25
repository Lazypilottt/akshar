import { expansion } from '@akshar/pseudo';
import { overflow } from './overflow';
import { params, type Checker } from './types';

/**
 * Class 10: places where a translation may not fit. Stress text is as wide as nine of ten
 * translations, so what does not fit now is a risk. It is a serious one when not even a
 * translation of the usual width fits.
 */
export const lengthRisk: Checker = (input) =>
  overflow(input).map((problem) => {
    const { text, message } = problem;
    const { id, params: known } = message;
    const source = input.sourceOf(text);
    if (id === 'overflow.page' || id === 'overflow.clamped') {
      const name = id === 'overflow.page' ? 'length-risk.page' : 'length-risk.lines';
      return { ...problem, class: 'length-risk', message: { id: name, params: known } } as const;
    }
    const wider = source && expansion(source.text, input.language.code);
    const need = known['need'] as number;
    const usual = wider ? (need * wider.half) / wider.most : need;
    const fits = usual <= (known['room'] as number);
    return {
      ...problem,
      class: 'length-risk',
      severity: fits ? 'minor' : problem.severity,
      message: { id: 'length-risk.width', params: { ...known, ...params({ usual }) } },
    } as const;
  });
