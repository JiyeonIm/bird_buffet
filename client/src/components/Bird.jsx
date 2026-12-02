import { memo } from 'react';
import { characterSvg } from '../game/characters.js';
import { CHARACTERS } from '../../../shared/constants.js';

/** 정적 새 아바타 (SVG 문자열을 그대로 삽입) */
export const Bird = memo(function Bird({ id, size = 64, className = '' }) {
  return (
    <span
      className={`bird ${className}`}
      style={{ width: size, height: size }}
      dangerouslySetInnerHTML={{ __html: characterSvg(id) }}
    />
  );
});

export function CharacterPicker({ value, onChange, compact = false }) {
  return (
    <div className={`picker ${compact ? 'compact' : ''}`} role="radiogroup" aria-label="캐릭터 선택">
      {CHARACTERS.map((c) => (
        <button
          key={c.id}
          type="button"
          role="radio"
          aria-checked={value === c.id}
          className={`pick ${value === c.id ? 'on' : ''}`}
          onClick={() => onChange(c.id)}
          title={c.desc}
        >
          <Bird id={c.id} size={compact ? 52 : 68} />
          <span className="pick-name">{c.name}</span>
        </button>
      ))}
    </div>
  );
}
