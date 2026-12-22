export type DiceResultLabel =
  | 'クリティカル'
  | 'スペシャル'
  | '成功'
  | '失敗'
  | 'ファンブル';

export interface CCBRollResult {
  command: string;
  rollValue: number;
  targetValue: number;
  resultLabel: DiceResultLabel;
  message: string;
}

/**
 * 1〜100 の乱数を返す
 */
function rollD100(): number {
  return Math.floor(Math.random() * 100) + 1;
}

/**
 * クトゥルフ神話TRPG（第6版）準拠の CCB 判定を実行する
 * 1. ファンブル：100（常に）、または 96〜100 かつ 目標値より大きい
 * 2. クリティカル：1〜5 かつ 目標値以下
 * 3. スペシャル：Math.floor(target / 5) 以下
 * 4. 成功：目標値以下
 * 5. 失敗：目標値より大きい
 */
export function rollCCB(skillName: string, targetValue: number): CCBRollResult {
  const safeTarget = Math.min(100, Math.max(1, Math.trunc(targetValue)));
  const rollValue = rollD100();
  const specialThreshold = Math.floor(safeTarget / 5);

  let resultLabel: DiceResultLabel;
  if (rollValue === 100 || (rollValue >= 96 && rollValue > safeTarget)) {
    resultLabel = 'ファンブル';
  } else if (rollValue <= 5 && rollValue <= safeTarget) {
    resultLabel = 'クリティカル';
  } else if (rollValue <= specialThreshold) {
    resultLabel = 'スペシャル';
  } else if (rollValue <= safeTarget) {
    resultLabel = '成功';
  } else {
    resultLabel = '失敗';
  }

  const command = `CCB<=${safeTarget} 【${skillName}】`;
  const message = `${command} → ${rollValue} → ${resultLabel}`;

  return {
    command,
    rollValue,
    targetValue: safeTarget,
    resultLabel,
    message,
  };
}