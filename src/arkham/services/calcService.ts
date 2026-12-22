export interface BaseStats {
  str: number;
  con: number;
  pow: number;
  dex: number;
  app: number;
  siz: number;
  intVal: number;
  edu: number;
}

export interface DerivedStats {
  hpMax: number;
  mpMax: number;
  sanInit: number;
  ide: number;
  luck: number;
  know: number;
  db: string;
  indefiniteInsanity: number;
  jobPointsMax: number;
  interestPointsMax: number;
}

/**
 * STR + SIZ からダメージボーナス（DB）を算出する（第6版準拠）
 */
export function calculateDamageBonus(str: number, siz: number): string {
  const total = str + siz;
  if (total <= 12) return '-1D6';
  if (total <= 16) return '-1D4';
  if (total <= 24) return '±0';
  if (total <= 33) return '+1D4';
  return '+1D6';
}

/**
 * 基本能力値から派生値・技能ポイントを計算する（第6版準拠）
 */
export function calculateDerivedStats(stats: BaseStats): DerivedStats {
  const hpMax = Math.ceil((stats.con + stats.siz) / 2);
  const mpMax = stats.pow;
  const sanInit = stats.pow * 5;
  const ide = stats.intVal * 5;
  const luck = stats.pow * 5;
  const know = stats.edu * 5;
  const db = calculateDamageBonus(stats.str, stats.siz);
  const indefiniteInsanity = Math.floor(sanInit * 0.2);
  const jobPointsMax = stats.edu * 20;
  const interestPointsMax = stats.intVal * 10;

  return {
    hpMax,
    mpMax,
    sanInit,
    ide,
    luck,
    know,
    db,
    indefiniteInsanity,
    jobPointsMax,
    interestPointsMax,
  };
}

/**
 * 能力値を 2〜18 の範囲に制限して整数化する
 */
export function clampStat(value: number): number {
  if (!Number.isFinite(value)) return 10;
  return Math.min(18, Math.max(2, Math.trunc(value)));
}