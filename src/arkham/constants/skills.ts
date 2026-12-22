export type SkillCategory =
  | '戦闘技能'
  | '探索技能'
  | '行動技能'
  | '交渉技能'
  | '知識技能';

export interface SkillPreset {
  category: SkillCategory;
  name: string;
  baseValue: number;
}

/**
 * クトゥルフ神話TRPG（第6版）基本技能プリセット（計59種）
 * 戦闘12・探索12・行動11・交渉5・知識19
 */
export const SKILL_PRESETS: SkillPreset[] = [
  // 戦闘技能（12種）
  { category: '戦闘技能', name: '回避', baseValue: 30 },
  { category: '戦闘技能', name: 'キック', baseValue: 25 },
  { category: '戦闘技能', name: '組み付き', baseValue: 25 },
  { category: '戦闘技能', name: 'こぶし（パンチ）', baseValue: 50 },
  { category: '戦闘技能', name: '頭突き', baseValue: 10 },
  { category: '戦闘技能', name: '投擲', baseValue: 25 },
  { category: '戦闘技能', name: 'マーシャルアーツ', baseValue: 1 },
  { category: '戦闘技能', name: '拳銃', baseValue: 20 },
  { category: '戦闘技能', name: 'サブマシンガン', baseValue: 15 },
  { category: '戦闘技能', name: 'ショットガン', baseValue: 30 },
  { category: '戦闘技能', name: 'マシンガン', baseValue: 15 },
  { category: '戦闘技能', name: 'ライフル', baseValue: 25 },

  // 探索技能（12種）
  { category: '探索技能', name: '応急手当', baseValue: 30 },
  { category: '探索技能', name: '鍵開け', baseValue: 1 },
  { category: '探索技能', name: '隠す', baseValue: 15 },
  { category: '探索技能', name: '隠れる', baseValue: 10 },
  { category: '探索技能', name: '聞き耳', baseValue: 25 },
  { category: '探索技能', name: '忍び歩き', baseValue: 10 },
  { category: '探索技能', name: '写真術', baseValue: 10 },
  { category: '探索技能', name: '精神分析', baseValue: 1 },
  { category: '探索技能', name: '追跡', baseValue: 10 },
  { category: '探索技能', name: '登攀', baseValue: 40 },
  { category: '探索技能', name: '図書館', baseValue: 25 },
  { category: '探索技能', name: '目星', baseValue: 25 },

  // 行動技能（11種）
  { category: '行動技能', name: '運転', baseValue: 20 },
  { category: '行動技能', name: '機械修理', baseValue: 20 },
  { category: '行動技能', name: '重機械操作', baseValue: 1 },
  { category: '行動技能', name: '乗馬', baseValue: 5 },
  { category: '行動技能', name: '水泳', baseValue: 25 },
  { category: '行動技能', name: '製作', baseValue: 5 },
  { category: '行動技能', name: '操縦', baseValue: 1 },
  { category: '行動技能', name: '跳躍', baseValue: 25 },
  { category: '行動技能', name: '電気修理', baseValue: 10 },
  { category: '行動技能', name: 'ナビゲート', baseValue: 10 },
  { category: '行動技能', name: '変装', baseValue: 1 },

  // 交渉技能（5種）
  { category: '交渉技能', name: '言いくるめ', baseValue: 5 },
  { category: '交渉技能', name: '信用', baseValue: 15 },
  { category: '交渉技能', name: '説得', baseValue: 15 },
  { category: '交渉技能', name: '値切り', baseValue: 5 },
  { category: '交渉技能', name: '母国語', baseValue: 55 },

  // 知識技能（19種）
  { category: '知識技能', name: '知識', baseValue: 5 },
  { category: '知識技能', name: 'オカルト', baseValue: 5 },
  { category: '知識技能', name: '化学', baseValue: 1 },
  { category: '知識技能', name: 'クトゥルフ神話', baseValue: 0 },
  { category: '知識技能', name: '芸術', baseValue: 5 },
  { category: '知識技能', name: '経理', baseValue: 10 },
  { category: '知識技能', name: '考古学', baseValue: 1 },
  { category: '知識技能', name: 'コンピューター', baseValue: 1 },
  { category: '知識技能', name: '心理学', baseValue: 5 },
  { category: '知識技能', name: '人類学', baseValue: 1 },
  { category: '知識技能', name: '生物学', baseValue: 1 },
  { category: '知識技能', name: '地質学', baseValue: 1 },
  { category: '知識技能', name: '電子工学', baseValue: 1 },
  { category: '知識技能', name: '天文学', baseValue: 1 },
  { category: '知識技能', name: '博物学', baseValue: 10 },
  { category: '知識技能', name: '物理学', baseValue: 1 },
  { category: '知識技能', name: '法律', baseValue: 5 },
  { category: '知識技能', name: '薬学', baseValue: 1 },
  { category: '知識技能', name: '歴史', baseValue: 20 },
];