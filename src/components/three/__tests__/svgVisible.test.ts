import { describe, expect, it } from 'vitest';
import { displayOf, displayRules, stripHiddenSvg } from '../svgVisible';

describe('displayRules', () => {
  it('encuentra las capas apagadas de Illustrator', () => {
    const css = `.st0 { fill: #010101; stroke-width: 1.22px; } .st2 { opacity: .71; } .st3, .st4 { display: none; }`;
    expect(displayRules(css)).toEqual([
      { selector: '.st3', hidden: true },
      { selector: '.st4', hidden: true },
    ]);
  });

  it('respeta una regla posterior que vuelve a mostrar e ignora comentarios', () => {
    expect(displayRules('/* .a{display:none} */ .b{display:none} .b{display:inline}')).toEqual([
      { selector: '.b', hidden: true },
      { selector: '.b', hidden: false },
    ]);
  });
});

describe('displayOf', () => {
  it('lee el estilo en línea', () => {
    expect(displayOf('fill:#000;display:none')).toBe('none');
    expect(displayOf('fill:#000')).toBeNull();
  });
});

describe('stripHiddenSvg', () => {
  it('no toca un vector sin nada oculto', () => {
    const svg = '<svg><path d="M0 0h1v1z"/></svg>';
    expect(stripHiddenSvg(svg)).toBe(svg);
  });
});
