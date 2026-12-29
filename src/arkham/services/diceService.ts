

export interface CcbResult {
  expression: string;
  rolled: number;
  target: number;
  resultLabel: 'クリティカル' | 'スペシャル' | '成功' | '失敗' | 'ファンブル';
  message: string;
}

export interface CustomDiceResult {
  expression: string;
  rolled: number;
  details: string;
  message: string;
}

/**
 * クトゥルフ神話TRPG 第6版 CCB 判定
 */
export function rollCcb(
  skillName: string,
  target: number,
  characterName?: string | null
): CcbResult {
  const safeTarget = Math.max(1, Math.min(100, Math.floor(target)));
  const rolled = Math.floor(Math.random() * 100) + 1;
  const specialThreshold = Math.floor(safeTarget / 5);

  let resultLabel: CcbResult['resultLabel'];
  if (rolled <= 5 && rolled <= safeTarget) {
    resultLabel = 'クリティカル';
  } else if (rolled >= 96 && rolled > safeTarget) {
    resultLabel = 'ファンブル';
  } else if (rolled <= specialThreshold && rolled <= safeTarget) {
    resultLabel = 'スペシャル';
  } else if (rolled <= safeTarget) {
    resultLabel = '成功';
  } else {
    resultLabel = '失敗';
  }

  const prefix = characterName ? `【${characterName}】` : '';
  const expression = `CCB<=${safeTarget} 【${skillName}】`;
  const message = `${prefix}${expression} → ${rolled} → ${resultLabel}`;

  return {
    expression,
    rolled,
    target: safeTarget,
    resultLabel,
    message,
  };
}

/**
 * 自由ダイス（例: 1d10, 2d6+3, 1d100-5）
 */
export function rollCustomDice(
  rawExpression: string,
  characterName?: string | null
): CustomDiceResult {
  const cleaned = rawExpression.trim().replace(/\s+/g, '').toLowerCase();
  const match = cleaned.match(/^(\d{1,2})d(\d{1,4})([+-]\d{1,4})?$/);

  if (!match) {
    throw new Error('ダイス式は「1d10」「2d6+3」のような形式で入力してください。');
  }

  const count = Number(match[1]);
  const sides = Number(match[2]);
  const modifier = match[3] ? Number(match[3]) : 0;

  if (count < 1 || count > 20 || sides < 2 || sides > 1000) {
    throw new Error('ダイス数は1〜20、面数は2〜1000の範囲で指定してください。');
  }

  const rolls: number[] = [];
  let sum = 0;
  for (let i = 0; i < count; i++) {
    const r = Math.floor(Math.random() * sides) + 1;
    rolls.push(r);
    sum += r;
  }

  const total = sum + modifier;
  const modText = modifier === 0 ? '' : modifier > 0 ? `+${modifier}` : `${modifier}`;
  const expression = `${count}D${sides}${modText}`;
  const details = `[${rolls.join(',')}]${modText}`;
  const prefix = characterName ? `【${characterName}】` : '';
  const message = `${prefix}${expression} → ${details} → ${total}`;

  return {
    expression,
    rolled: total,
    details,
    message,
  };
}